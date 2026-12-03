# Bloquear agora (só o dono): bloqueia antes do vencimento, inclusive cliente em teste, e o bloqueio chega ao sistema (TORQ: profiles.suspended).
# Desbloquear devolve o acesso. Cliente em teste continua sem cobrança (sem mensalidade, sem pagamento, sem comissão).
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
adm=user("adm@p49.test","Jean Admin","business"); sql(f"insert into admins(user_id) values ('{adm}')")
tst=user("teste@p49.test","TESTE Araujo","pro")
real=user("real@p49.test","Oficina Em Dia","pro")
prof=lambda u: sql(f"select suspended from profiles where id='{u}'")
row=lambda pg,n: pg.locator("[data-testid=client-row]",has_text=n)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/opt/pw-browsers/chromium-1243/chrome-linux64/chrome",args=["--no-sandbox"]); c=b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,is_mobile=True); pg=c.new_page()
    pg.goto(BASE+"/entrar",wait_until="networkidle"); pg.fill("input[name=email]","adm@p49.test"); pg.fill("input[name=password]","senhaforte123"); pg.click("button[type=submit]:not([aria-label])"); pg.wait_for_timeout(3000)
    pg.goto(BASE+"/comercial/clientes",wait_until="networkidle")
    sql("update sales_clients set amount=250000, due_day=20, first_due='2027-01-20', start_date='2026-12-01', needs_review=false")
    sql("update sales_clients set amount=0, trial_until='2026-12-31' where business_name='TESTE Araujo'")
    pg.goto(BASE+"/comercial/clientes",wait_until="networkidle")
    t=row(pg,"TESTE Araujo")
    record("Cliente em teste aparece em teste, sem Bloquear normal", t.get_attribute("data-stage")=="trial" and t.locator("[data-testid=client-block]").count()==0, t.get_attribute("data-stage"))
    record("Dono vê Bloquear agora no cliente em teste", t.locator("[data-testid=client-block-now-box]").count()==1)
    t.locator("[data-testid=client-block-now-box] summary").click(); t.locator("[data-testid=client-block-now]").click(); pg.wait_for_timeout(2500)
    pg.goto(BASE+"/comercial/clientes",wait_until="networkidle"); t=row(pg,"TESTE Araujo")
    record("Bloquear agora suspende a conta no sistema", prof(tst)=="t", prof(tst))
    record("Aparece bloqueado, sem erro, com Desbloquear e sem Marcar pago", t.get_attribute("data-stage")=="blocked" and t.locator("[data-testid=client-sync-fail]").count()==0 and t.locator("[data-testid=client-unblock]").count()==1 and t.locator("[data-testid=client-pay]").count()==0, t.inner_text()[:300])
    record("O outro cliente não muda", prof(real)=="f" and row(pg,"Oficina Em Dia").get_attribute("data-stage")=="ok")
    pg.screenshot(path="/tmp/p49-bloqueado.png",full_page=True)
    t.locator("[data-testid=client-unblock]").click(); pg.wait_for_timeout(2500)
    pg.goto(BASE+"/comercial/clientes",wait_until="networkidle"); t=row(pg,"TESTE Araujo")
    record("Desbloquear devolve o acesso e volta a Em teste", prof(tst)=="f" and t.get_attribute("data-stage")=="trial", [prof(tst), t.get_attribute("data-stage")])
    record("Nenhuma cobrança, pagamento ou comissão do cliente em teste", sql("select (select count(*) from sales_client_payments p join sales_clients c on c.id=p.client_id where c.business_name='TESTE Araujo')||'|'||(select count(*) from sales_charges h join sales_clients c on c.id=h.client_id where c.business_name='TESTE Araujo')")=="0|0")
    h=sql("select string_agg(action||':'||coalesce(detail,''),' / ' order by l.created_at) from sales_client_log l join sales_clients c on c.id=l.client_id where c.business_name='TESTE Araujo'")
    record("Histórico registra bloqueio e liberação", "blocked:Bloqueado manualmente" in h and "unblocked" in h, h)
    # cliente em dia: dono também pode bloquear e liberar
    r=row(pg,"Oficina Em Dia"); r.locator("[data-testid=client-block-now-box] summary").click(); r.locator("[data-testid=client-block-now]").click(); pg.wait_for_timeout(2500)
    record("Cliente em dia também pode ser bloqueado pelo dono", prof(real)=="t", prof(real))
    pg.goto(BASE+"/comercial/clientes",wait_until="networkidle"); row(pg,"Oficina Em Dia").locator("[data-testid=client-unblock]").click(); pg.wait_for_timeout(2500)
    record("E liberado de novo", prof(real)=="f", prof(real))
    b.close()
print(f"\n{sum(res)}/{len(res)}"); sys.exit(0 if all(res) else 1)
