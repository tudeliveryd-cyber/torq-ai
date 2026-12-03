import subprocess, sys
from playwright.sync_api import sync_playwright
BASE="http://localhost:3100"
def sql(q):
    r=subprocess.run(["psql","-h","/tmp","-p","5499","-U","postgres","-X","-q","-t","-A","-d","e2e","-c",q],capture_output=True,text=True)
    if r.returncode: print("SQL ERR",r.stderr)
    return r.stdout.strip()
res=[]
def record(n,ok,info=""):
    res.append(ok); print(("PASS " if ok else "FAIL ")+n+("" if ok else f"  [{str(info)[:400]}]"))
sql("truncate auth.users cascade"); sql("truncate sales_clients cascade"); sql("truncate sales_sync"); sql("delete from sales_products")
def user(email,name,plan="free"):
    u=sql(f"insert into auth.users (email, raw_user_meta_data, encrypted_password) values ('{email}', '{{\"full_name\":\"{name}\"}}', 'senhaforte123') returning id").splitlines()[0]
    sql(f"update profiles set plan_id='{plan}' where id='{u}'"); return u
adm=user("adm@p34.test","Jean Admin","business"); sql(f"insert into admins(user_id) values ('{adm}')")
pago=user("oficina@p34.test","Carlos Dono","pro"); sql(f"update profiles set account_type='workshop' where id='{pago}'"); sql(f"insert into workshops(name,owner_id,phone,city) values ('Taller Carlos','{pago}','0982 555 666','Santa Rita')")
sql(f"insert into subscriptions(user_id,plan_id,status,current_period_start,current_period_end) values ('{pago}','pro','active',now()-interval '20 days', '2026-12-10T15:00:00Z')")
user("gratis@p34.test","Gratis")
user("demo.torq@usuarios.torqaiassist.com","Demo","business_total")
manual=user("manual@p34.test","Joao Manual","plus")
sql("insert into sales_products(name) values ('TORQ AI')")
sql(f"insert into sales_clients(business_name,amount,start_date,due_day) values ('Joao Manual',200000,'2026-11-01',15)")
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/opt/pw-browsers/chromium-1243/chrome-linux64/chrome",args=["--no-sandbox"]); c=b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,is_mobile=True); pg=c.new_page()
    pg.goto(BASE+"/entrar",wait_until="networkidle"); pg.fill("input[name=email]","adm@p34.test"); pg.fill("input[name=password]","senhaforte123"); pg.click("button[type=submit]:not([aria-label])"); pg.wait_for_timeout(3000)
    pg.goto(BASE+"/comercial/clientes",wait_until="networkidle")
    rows=sql("select business_name||'|'||coalesce(source,'')||'|'||needs_review from sales_clients order by business_name")
    record("Só a oficina paga entra (sem admin, grátis e demo); o manual é ligado", rows=="Joao Manual|torq|false\nTaller Carlos|torq|true", rows)
    record("Produto TORQ AI ligado ao conector (sem duplicar) e os sistemas principais com a sua aba", sql("select count(*) from sales_products where connector='torq'")=="1" and sql("select string_agg(connector,',' order by connector) from sales_products")=="agenda,caixa,guia,igreja,pulpito,torq,vitrix", sql("select string_agg(name||':'||coalesce(connector,''),',') from sales_products"))
    t=sql("select first_due||'|'||due_day||'|'||coalesce(contact_phone,'')||'|'||coalesce(plan,'') from sales_clients where business_name='Taller Carlos'")
    record("Vencimento vem da assinatura do TORQ", t.startswith("2026-12-10|10|0982 555 666|"), t)
    rv=pg.locator("[data-testid=client-review-row]")
    record("Aparece em Novos clientes dos sistemas", rv.count()==1 and "Taller Carlos" in rv.inner_text() and "TORQ AI" in rv.inner_text(), rv.all_inner_texts())
    pg.screenshot(path="/tmp/p34-novos.png",full_page=True)
    rv.locator("input[name=amount]").fill("250000"); rv.locator("button[type=submit]").click(); pg.wait_for_timeout(2500)
    pg.goto(BASE+"/comercial/clientes",wait_until="networkidle")
    record("Confirmar tira da lista de novos e grava o valor", pg.locator("[data-testid=client-review-row]").count()==0 and sql("select amount||'|'||needs_review from sales_clients where business_name='Taller Carlos'")=="250000|false")
    st=pg.locator("[data-testid=client-row]",has_text="Taller Carlos").get_attribute("data-stage")
    record("Cliente confirmado vence 10/12, em dia, sem meses atrasados", st=="ok" and "10/12" in pg.locator("[data-testid=client-row]",has_text="Taller Carlos").inner_text(), st)
    # rodar de novo não duplica
    pg.locator("[data-testid=client-sync-now]").click(); pg.wait_for_timeout(3000)
    record("Buscar agora de novo não duplica", sql("select count(*) from sales_clients")=="2")
    # cliente novo no TORQ aparece sozinho
    n2=user("nova@p34.test","Nova Oficina","pro")
    pg.locator("[data-testid=client-sync-now]").click(); pg.wait_for_timeout(3000)
    pg.goto(BASE+"/comercial/clientes",wait_until="networkidle")
    record("Conta paga nova no TORQ aparece", pg.locator("[data-testid=client-review-row]",has_text="Nova Oficina").count()==1)
    record("Aviso da Central sem chave", "chave do Firebase" in pg.locator("[data-testid=client-sync]").inner_text())
    # dias grátis no cadastro manual
    pg.locator("[data-testid=client-new]").click(); f=pg.locator("details",has=pg.locator("[data-testid=client-new]"))
    f.locator("input[name=business_name]").fill("Loja Gratis"); f.locator("input[name=start_date]").fill("2026-12-01"); f.locator("input[name=due_day]").fill("5"); f.locator("input[name=first_due]").fill("2027-01-05"); f.locator("button[type=submit]").click(); pg.wait_for_timeout(2500)
    pg.goto(BASE+"/comercial/clientes",wait_until="networkidle")
    txt=pg.locator("[data-testid=client-row]",has_text="Loja Gratis").inner_text()
    record("Primeiro vencimento dá dias grátis (próximo: 05/01)", "05/01" in txt and pg.locator("[data-testid=client-row]",has_text="Loja Gratis").get_attribute("data-stage")=="ok", txt)
    # tela de sistemas tem o conector
    pg.goto(BASE+"/comercial/sistemas",wait_until="networkidle")
    record("Sistemas: campo Clientes vêm de", pg.locator("select[name=connector]").count()>=1)
    pg.goto(BASE+"/comercial/clientes",wait_until="networkidle"); pg.screenshot(path="/tmp/p34-lista.png",full_page=True)
    b.close()
print(f"\n{sum(res)}/{len(res)}"); sys.exit(0 if all(res) else 1)
