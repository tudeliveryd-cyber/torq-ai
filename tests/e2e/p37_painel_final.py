# Painel Araújo Tech: criar acesso nos sistemas da Central, bloqueio automático diário e lembretes de hoje.
import subprocess, sys, urllib.request, urllib.parse, json
from playwright.sync_api import sync_playwright
BASE="http://localhost:3100"
def sql(q):
    r=subprocess.run(["psql","-h","/tmp","-p","5499","-U","postgres","-X","-q","-t","-A","-d","e2e","-c",q],capture_output=True,text=True)
    if r.returncode: print("SQL ERR",r.stderr)
    return r.stdout.strip()
res=[]
def record(n,ok,info=""):
    res.append(ok); print(("PASS " if ok else "FAIL ")+n+("" if ok else f"  [{str(info)[:400]}]"))
def cron(auth=True):
    req=urllib.request.Request(BASE+"/api/cron/comercial",headers={"authorization":"Bearer test-cron-secret"} if auth else {})
    try:
        with urllib.request.urlopen(req) as r: return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e: return e.code, None
sql("truncate auth.users cascade"); sql("truncate sales_clients cascade"); sql("truncate sales_sync"); sql("delete from sales_products"); sql("update sales_config set auto_block=false, auto_last_run=null, auto_last_count=0, auto_last_error=null")
def user(email,name,plan="free"):
    u=sql(f"insert into auth.users (email, raw_user_meta_data, encrypted_password) values ('{email}', '{{\"full_name\":\"{name}\"}}', 'senhaforte123') returning id").splitlines()[0]
    sql(f"update profiles set plan_id='{plan}' where id='{u}'"); return u
adm=user("adm@p37.test","Jean Admin","business"); sql(f"insert into admins(user_id) values ('{adm}')")
socio=user("socio@p37.test","Socio"); sql(f"insert into sales_staff(user_id, name) values ('{socio}','Socio')")
of=user("atrasada@p37.test","Oficina Atrasada","pro")
# clientes: atrasado ligado ao TORQ, atrasado sem confirmar, vence hoje com WhatsApp, em dia
sql("insert into sales_products(name, connector) values ('TORQ AI','torq')")
pid=sql("select id from sales_products where connector='torq'")
sql(f"insert into sales_clients(business_name,amount,start_date,due_day,first_due,grace_days,source,external_id,product_id,contact_phone) values ('Oficina Atrasada',250000,'2026-11-01',10,'2026-11-10',5,'torq','{of}','{pid}','0982 555 666')")
sql("insert into sales_clients(business_name,amount,start_date,due_day,first_due,grace_days,needs_review) values ('Sem Confirmar',100000,'2026-11-01',10,'2026-11-10',5,true)")
sql("insert into sales_clients(business_name,amount,start_date,due_day,first_due,contact_phone,contact_name) values ('Vence Hoje',90000,'2026-11-01',2,'2026-12-02','0981 222 333','Rosa Lima')")
sql("insert into sales_clients(business_name,amount,start_date,due_day,first_due) values ('Em Dia',90000,'2026-11-01',28,'2026-12-28')")
def login(pg,e):
    pg.goto(BASE+"/entrar",wait_until="networkidle"); pg.fill("input[name=email]",e); pg.fill("input[name=password]","senhaforte123"); pg.click("button[type=submit]:not([aria-label])"); pg.wait_for_timeout(3000)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/opt/pw-browsers/chromium-1243/chrome-linux64/chrome",args=["--no-sandbox"])
    pg=b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,is_mobile=True).new_page()
    login(pg,"adm@p37.test"); pg.goto(BASE+"/comercial/clientes",wait_until="networkidle")
    # lembretes
    rm=pg.locator("[data-testid=client-remind-row]")
    txt=" | ".join(rm.all_inner_texts())
    record("Lembretes de hoje: vence hoje e atrasado, sem os em dia e sem os não confirmados", "Vence Hoje" in txt and "Oficina Atrasada" in txt and "Em Dia" not in txt and "Sem Confirmar" not in txt, txt)
    wa=pg.locator("[data-testid=client-remind-row]",has_text="Vence Hoje").locator("[data-testid=client-remind-wa]").get_attribute("href") or ""
    record("Lembrete com WhatsApp pronto (595 + texto)", wa.startswith("https://wa.me/595981222333?text=") and "Rosa" in urllib.parse.unquote(wa), wa[:120])
    # bloqueio automático desligado: cron não faz nada
    st,body=cron()
    record("Rotina diária com bloqueio desligado não bloqueia ninguém", st==200 and body["blocked"]==0 and sql("select count(*) from sales_clients where blocked_at is not null")=="0", body)
    record("Rotina sem a senha do cron é recusada", cron(False)[0]==401)
    record("Começa desligado", "Desligado" in pg.locator("[data-testid=client-auto]").inner_text())
    pg.locator("[data-testid=client-auto-toggle]").click(); pg.wait_for_timeout(2500); pg.goto(BASE+"/comercial/clientes",wait_until="networkidle")
    record("Administrador liga o bloqueio automático", sql("select auto_block from sales_config")=="t" and "Ligado" in pg.locator("[data-testid=client-auto]").inner_text())
    st,body=cron()
    record("Rotina bloqueia só o atrasado confirmado", st==200 and body["blocked"]==1 and sql("select string_agg(business_name,',') from sales_clients where blocked_at is not null")=="Oficina Atrasada", [body, sql("select string_agg(business_name,',') from sales_clients where blocked_at is not null")])
    record("Bloqueia também no TORQ", sql(f"select suspended||'|'||coalesce(suspended_reason,'') from profiles where id='{of}'")=="true|Comercial: falta de pagamento")
    record("Histórico: quem bloqueou foi o Bloqueio automático", sql("select string_agg(action,',' order by created_at) from sales_client_log where actor_name='Bloqueio automático'")=="blocked,system_blocked")
    record("Rodar de novo não bloqueia duas vezes", cron()[1]["blocked"]==0)
    pg.goto(BASE+"/comercial/clientes",wait_until="networkidle")
    record("Painel mostra a última rotina", "Última rotina" in pg.locator("[data-testid=client-auto]").inner_text())
    pg.screenshot(path="/tmp/p37-auto.png",full_page=True)
    # criar acesso em sistema da Central
    pg.locator("[data-testid=access-open]").click(); pg.select_option("[data-testid=access-system]","vitrix")
    f=pg.locator("[data-testid=access-form]")
    f.locator("input[name=business]").fill("Pizzaria Bella"); f.locator("input[name=owner]").fill("Ana"); f.locator("input[name=phone]").fill("0982 777 888"); f.locator("input[name=city]").fill("Santa Rita")
    f.locator("input[name=amount]").fill("150000"); f.locator("input[name=first_due]").fill("2026-12-12")
    f.locator("[data-testid=access-submit]").click(); pg.wait_for_timeout(3000)
    href=pg.locator("[data-testid=access-central]").get_attribute("href") or ""
    qs=urllib.parse.parse_qs(urllib.parse.urlparse(href).query)
    record("Botão abre a Central com o cadastro preenchido", href.startswith("https://araujotechsistemas.com/admin/?") and qs.get("sys")==["catalogo"] and qs.get("name")==["Pizzaria Bella"] and qs.get("lp")==["150000"] and qs.get("trial")==["10"], href)
    row=sql("select amount||'|'||due_day||'|'||first_due||'|'||coalesce(source,'-')||'|'||needs_review||'|'||(select connector from sales_products where id=product_id) from sales_clients where business_name='Pizzaria Bella'")
    record("Cliente já entra no painel com valor e vencimento, esperando a Central", row=="150000|12|2026-12-12|-|false|vitrix", row)
    pg.screenshot(path="/tmp/p37-central.png",full_page=True)
    # sócio: vê o estado, não liga/desliga
    p3=b.new_context(viewport={"width":390,"height":844}).new_page(); login(p3,"socio@p37.test"); p3.goto(BASE+"/comercial/clientes",wait_until="networkidle")
    record("Sócio vê o bloqueio automático mas não muda", p3.locator("[data-testid=client-auto]").count()==1 and p3.locator("[data-testid=client-auto-toggle]").count()==0)
    b.close()
print(f"\n{sum(res)}/{len(res)}"); sys.exit(0 if all(res) else 1)
