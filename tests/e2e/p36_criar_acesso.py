# Etapa 5: criar acesso ao TORQ pelo Painel Araújo Tech.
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
sql("truncate auth.users cascade"); sql("truncate sales_clients cascade"); sql("truncate sales_sync"); sql("delete from sales_products"); sql("delete from sales_reps")
def user(email,name,plan="free"):
    u=sql(f"insert into auth.users (email, raw_user_meta_data, encrypted_password) values ('{email}', '{{\"full_name\":\"{name}\"}}', 'senhaforte123') returning id").splitlines()[0]
    sql(f"update profiles set plan_id='{plan}' where id='{u}'"); return u
adm=user("adm@p36.test","Jean Admin","business"); sql(f"insert into admins(user_id) values ('{adm}')")
socio=user("socio@p36.test","Socio")
sql(f"insert into sales_staff(user_id, name) values ('{socio}','Socio')")
plan=sql("select id from plans where id<>'free' and active and coalesce(public_listed,true) order by sort_order limit 1")
def login(pg,e):
    pg.goto(BASE+"/entrar",wait_until="networkidle"); pg.fill("input[name=email]",e); pg.fill("input[name=password]","senhaforte123"); pg.click("button[type=submit]:not([aria-label])"); pg.wait_for_timeout(3000)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/opt/pw-browsers/chromium-1243/chrome-linux64/chrome",args=["--no-sandbox"])
    c=b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,is_mobile=True); pg=c.new_page()
    login(pg,"adm@p36.test"); pg.goto(BASE+"/comercial/clientes",wait_until="networkidle")
    pg.locator("[data-testid=access-open]").click()
    pg.select_option("[data-testid=access-system]","vitrix")
    record("Outros sistemas: formulário com aviso da Central", pg.locator("[data-testid=access-central-note]").count()==1)
    pg.select_option("[data-testid=access-system]","torq")
    f=pg.locator("[data-testid=access-form]")
    f.locator("input[name=business]").fill("Taller Nuevo"); f.locator("input[name=owner]").fill("Mario"); f.locator("input[name=login]").fill("tallernuevo")
    f.locator("input[name=password]").fill("senhaforte123"); f.locator("input[name=phone]").fill("0982 111 222"); f.locator("input[name=city]").fill("Santa Rita")
    f.locator("input[name=amount]").fill("250000"); f.locator("input[name=first_due]").fill("2026-12-15")
    pg.screenshot(path="/tmp/p36-form.png",full_page=True)
    f.locator("[data-testid=access-submit]").click(); pg.wait_for_timeout(4000)
    ok=pg.locator("[data-testid=access-ok]")
    record("Mostra que criou, com o usuário para entrar", ok.count()==1 and "tallernuevo" in ok.inner_text(), pg.locator("[role=alert]").all_inner_texts())
    u=sql("select id from auth.users where email='tallernuevo@usuarios.torqaiassist.com'")
    record("Conta criada no TORQ", bool(u))
    record("Plano aplicado", sql(f"select plan_id from profiles where id='{u}'")==plan, sql(f"select plan_id from profiles where id='{u}'"))
    end=sql(f"select to_char(current_period_end at time zone 'America/Asuncion','YYYY-MM-DD') from subscriptions where user_id='{u}' order by created_at desc limit 1")
    record("Plano vale até o primeiro vencimento", end=="2026-12-15", end)
    record("Oficina criada", sql(f"select name||'|'||coalesce(city,'') from workshops where owner_id='{u}'")=="Taller Nuevo|Santa Rita")
    row=sql(f"select business_name||'|'||source||'|'||external_id||'|'||amount||'|'||due_day||'|'||first_due||'|'||needs_review from sales_clients where external_id='{u}'")
    record("Cliente no Painel ligado ao TORQ, com valor e vencimento", row==f"Taller Nuevo|torq|{u}|250000|15|2026-12-15|false", row)
    pg.goto(BASE+"/comercial/clientes",wait_until="networkidle")
    record("Aparece na lista, em dia, sem 'Falta confirmar'", pg.locator("[data-testid=client-row]",has_text="Taller Nuevo").count()==1 and "Falta confirmar" not in pg.locator("[data-testid=client-row]",has_text="Taller Nuevo").inner_text())
    pg.locator("[data-testid=client-sync-now]").click(); pg.wait_for_timeout(3000)
    record("Buscar agora não duplica", sql("select count(*) from sales_clients")=="1")
    # mesmo usuário de novo
    pg.locator("[data-testid=access-open]").click(); f=pg.locator("[data-testid=access-form]")
    f.locator("input[name=business]").fill("Outro"); f.locator("input[name=login]").fill("tallernuevo"); f.locator("input[name=password]").fill("senhaforte123"); f.locator("input[name=first_due]").fill("2026-12-20")
    f.locator("[data-testid=access-submit]").click(); pg.wait_for_timeout(3000)
    record("Usuário repetido: avisa e não cria", "Já existe" in " ".join(pg.locator("[role=alert]").all_inner_texts()) and sql("select count(*) from sales_clients")=="1", pg.locator("[role=alert]").all_inner_texts())
    # com e-mail e sem senha: link para o cliente
    pg.goto(BASE+"/comercial/clientes",wait_until="networkidle"); pg.locator("[data-testid=access-open]").click(); f=pg.locator("[data-testid=access-form]")
    f.locator("input[name=business]").fill("Moto Center"); f.locator("input[name=login]").fill("moto@p36.test"); f.locator("input[name=phone]").fill("0983 333 444"); f.locator("input[name=first_due]").fill("2026-12-10")
    f.locator("[data-testid=access-submit]").click(); pg.wait_for_timeout(4000)
    record("Com e-mail e sem senha: link e WhatsApp para o cliente", pg.locator("[data-testid=access-link-result]").count()==1 and "wa.me" in (pg.locator("[data-testid=access-wa]").get_attribute("href") or ""), pg.locator("[role=alert]").all_inner_texts())
    pg.screenshot(path="/tmp/p36-link.png",full_page=True)
    # o novo cliente entra
    c2=b.new_context(viewport={"width":390,"height":844}); p2=c2.new_page()
    p2.goto(BASE+"/entrar",wait_until="networkidle"); p2.fill("input[name=email]","tallernuevo"); p2.fill("input[name=password]","senhaforte123"); p2.click("button[type=submit]:not([aria-label])"); p2.wait_for_timeout(4000)
    record("O cliente entra no TORQ com o usuário criado", "/entrar" not in p2.url, p2.url)
    # sócio não vê criar acesso
    c3=b.new_context(viewport={"width":390,"height":844}); p3=c3.new_page(); login(p3,"socio@p36.test"); p3.goto(BASE+"/comercial/clientes",wait_until="networkidle")
    record("Sócio não vê Criar acesso", p3.locator("[data-testid=access-box]").count()==0 and p3.locator("[data-testid=client-list]").count()==1)
    b.close()
print(f"\n{sum(res)}/{len(res)}"); sys.exit(0 if all(res) else 1)
