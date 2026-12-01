import subprocess, sys
from playwright.sync_api import sync_playwright
BASE="http://localhost:3100"
def sql(q):
    r=subprocess.run(["psql","-h","/tmp","-p","5499","-U","postgres","-X","-q","-t","-A","-d","e2e","-c",q],capture_output=True,text=True)
    if r.returncode: print("SQL ERR",r.stderr); 
    return r.stdout.strip()
res=[]
def record(n,ok,info=""):
    res.append(ok); print(("PASS " if ok else "FAIL ")+n+("" if ok else f"  [{str(info)[:300]}]"))
sql("truncate auth.users cascade"); sql("truncate sales_clients cascade")
def user(email,name):
    return sql(f"insert into auth.users (email, raw_user_meta_data, encrypted_password) values ('{email}', '{{\"full_name\":\"{name}\"}}', 'senhaforte123') returning id").splitlines()[0]
adm=user("adm@p32.test","Jean Admin"); sql(f"insert into admins(user_id) values ('{adm}')")
soc=user("socio@p32.test","Socio Teste"); sql(f"insert into sales_staff(user_id,name) values ('{soc}','Sócio Teste')")
prod=sql("insert into sales_products(name) values ('Guía de Santa Rita') returning id").splitlines()[0]
def cli(name,start,due,paid,phone="null",grace=5):
    i=sql(f"insert into sales_clients(business_name,product_id,plan,amount,start_date,due_day,contact_phone,contact_name,grace_days) values ('{name}','{prod}','Destaque',150000,'{start}',{due},{phone},'Ana Paula',{grace}) returning id").splitlines()[0]
    for p in paid: sql(f"insert into sales_client_payments(client_id,period,amount) values ('{i}','{p}',150000)")
    return i
ok_=cli("Loja Em Dia","2026-11-01",20,["2026-11-01"])
soon=cli("Loja Vence Logo","2026-11-01",5,["2026-11-01"],"'0982 111 222'")
gr=cli("Loja Tolerancia","2026-10-01",28,["2026-10-01"])
blk=cli("Loja Atrasada","2026-10-01",20,["2026-10-01"],"'0982 123 456'")
def stage(pg,name): 
    r=pg.locator("[data-testid=client-row]",has_text=name); return r.get_attribute("data-stage") if r.count() else None
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/opt/pw-browsers/chromium-1243/chrome-linux64/chrome",args=["--no-sandbox"]); c=b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,is_mobile=True); pg=c.new_page()
    pg.goto(BASE+"/entrar",wait_until="networkidle"); pg.fill("input[name=email]","adm@p32.test"); pg.fill("input[name=password]","senhaforte123"); pg.click("button[type=submit]:not([aria-label])"); pg.wait_for_timeout(3000)
    pg.goto(BASE+"/comercial/clientes",wait_until="networkidle")
    record("Em dia", stage(pg,"Loja Em Dia")=="ok", stage(pg,"Loja Em Dia"))
    record("Vence em breve", stage(pg,"Loja Vence Logo")=="soon")
    row=pg.locator("[data-testid=client-row]",has_text="Loja Tolerancia")
    record("Em tolerância dia 3 de 5", stage(pg,"Loja Tolerancia")=="grace" and "dia 3 de 5" in row.inner_text(), row.inner_text())
    record("Para bloquear com 11 dias de atraso", stage(pg,"Loja Atrasada")=="to_block" and "11 dia(s)" in pg.locator("[data-testid=client-row]",has_text="Loja Atrasada").inner_text())
    record("Para bloquear aparece primeiro", pg.locator("[data-testid=client-row]").first.get_attribute("data-stage")=="to_block")
    record("Contador Para bloquear = 1", "1" in pg.locator("[data-testid='client-kpi-Para bloquear']").inner_text())
    wa=pg.locator("[data-testid=client-row]",has_text="Loja Atrasada").locator("[data-testid=client-wa]").get_attribute("href") or ""
    record("Lembrete WhatsApp com número do Paraguai e mensagem de vencido", wa.startswith("https://wa.me/595982123456?text=") and "venci%C3%B3" in wa, wa)
    record("Botão bloquear só em quem passou da tolerância", pg.locator("[data-testid=client-block]").count()==1)
    pg.screenshot(path="/tmp/p32-lista.png",full_page=True)
    pg.locator("[data-testid=client-row]",has_text="Loja Atrasada").locator("[data-testid=client-block]").click(); pg.wait_for_timeout(2500)
    pg.goto(BASE+"/comercial/clientes",wait_until="networkidle")
    record("Bloquear marca como bloqueado", stage(pg,"Loja Atrasada")=="blocked" and "por Jean Admin" in pg.locator("[data-testid=client-row]",has_text="Loja Atrasada").inner_text(), pg.locator("[data-testid=client-row]",has_text="Loja Atrasada").inner_text())
    db=sql(f"select blocked_by||'|'||block_reason from sales_clients where id='{blk}'")
    record("Banco guarda quem e motivo", db.startswith("Jean Admin|Atrasado 11 dia(s)"), db)
    record("Histórico registra o bloqueio", sql(f"select count(*) from sales_client_log where client_id='{blk}' and action='blocked'")=="1")
    pg.goto(BASE+"/comercial/clientes?f=bloqueados",wait_until="networkidle")
    record("Filtro Bloqueados", pg.locator("[data-testid=client-row]").count()==1)
    pg.screenshot(path="/tmp/p32-bloqueado.png",full_page=True)
    pg.locator("[data-testid=client-row]",has_text="Loja Atrasada").locator("[data-testid=client-pay]").click(); pg.wait_for_timeout(2500)
    pg.goto(BASE+"/comercial/clientes",wait_until="networkidle")
    record("Pagar novembro desbloqueia sozinho", stage(pg,"Loja Atrasada") in ("ok","soon") and sql(f"select blocked_at is null from sales_clients where id='{blk}'")=="t", stage(pg,"Loja Atrasada"))
    acts=sql(f"select string_agg(action,',' order by id) from sales_client_log where client_id='{blk}'")
    record("Histórico: bloqueado, pago, desbloqueado", acts=="blocked,paid,unblocked", acts)
    # tolerância editável
    row=pg.locator("[data-testid=client-row]",has_text="Loja Tolerancia"); row.locator("summary").click()
    row.locator("input[name=grace_days]").fill("2"); row.locator("button[type=submit]").click(); pg.wait_for_timeout(2500)
    pg.goto(BASE+"/comercial/clientes",wait_until="networkidle")
    record("Tolerância 2 dias: passa a Para bloquear", stage(pg,"Loja Tolerancia")=="to_block" and sql(f"select grace_days from sales_clients where id='{gr}'")=="2", stage(pg,"Loja Tolerancia"))
    # cadastro novo com tolerância e id
    pg.locator("[data-testid=client-new]").click(); f=pg.locator("details",has=pg.locator("[data-testid=client-new]"))
    f.locator("input[name=business_name]").fill("Barbearia Nova"); f.locator("input[name=grace_days]").fill("3"); f.locator("input[name=external_id]").fill("barbearia-nova"); f.locator("button[type=submit]").click(); pg.wait_for_timeout(2500)
    record("Cadastro novo salva tolerância e id no sistema", sql("select grace_days||'|'||external_id from sales_clients where business_name='Barbearia Nova'")=="3|barbearia-nova")
    # desbloquear manual
    sql(f"update sales_clients set blocked_at=now(), blocked_by='x' where id='{gr}'")
    pg.goto(BASE+"/comercial/clientes?f=bloqueados",wait_until="networkidle")
    pg.locator("[data-testid=client-unblock]").click(); pg.wait_for_timeout(2500)
    record("Desbloquear manual", sql(f"select blocked_at is null from sales_clients where id='{gr}'")=="t")
    # sócio (só Comercial) vê e usa
    c2=b.new_context(viewport={"width":390,"height":844},is_mobile=True); q=c2.new_page()
    q.goto(BASE+"/entrar",wait_until="networkidle"); q.fill("input[name=email]","socio@p32.test"); q.fill("input[name=password]","senhaforte123"); q.click("button[type=submit]:not([aria-label])"); q.wait_for_timeout(3000)
    q.goto(BASE+"/comercial/clientes",wait_until="networkidle")
    record("Sócio vê a lista e o histórico", q.locator("[data-testid=client-row]").count()==5 and q.locator("[data-testid=client-history]").count()>=1, q.url)
    q.locator("[data-testid=client-block]").first.click(); q.wait_for_timeout(2500)
    record("Sócio consegue bloquear", sql(f"select blocked_by from sales_clients where id='{gr}'") in ("Socio Teste","Sócio Teste"), sql(f"select blocked_by from sales_clients where id='{gr}'"))
    b.close()
print(f"\n{sum(res)}/{len(res)}"); sys.exit(0 if all(res) else 1)
