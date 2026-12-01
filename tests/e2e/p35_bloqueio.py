# Etapa 3: bloquear no Comercial bloqueia de verdade no TORQ (profiles.suspended).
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
adm=user("adm@p35.test","Jean Admin","business"); sql(f"insert into admins(user_id) values ('{adm}')")
of=user("oficina@p35.test","Pedro Dono","pro")
outra=user("outra@p35.test","Oficina Outra","pro")
prof=lambda u: sql(f"select suspended||'|'||coalesce(suspended_reason,'') from profiles where id='{u}'")
row=lambda pg,n: pg.locator("[data-testid=client-row]",has_text=n)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/opt/pw-browsers/chromium-1243/chrome-linux64/chrome",args=["--no-sandbox"]); c=b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,is_mobile=True); pg=c.new_page()
    pg.goto(BASE+"/entrar",wait_until="networkidle"); pg.fill("input[name=email]","adm@p35.test"); pg.fill("input[name=password]","senhaforte123"); pg.click("button[type=submit]:not([aria-label])"); pg.wait_for_timeout(3000)
    pg.goto(BASE+"/comercial/clientes",wait_until="networkidle")
    record("Clientes do TORQ chegam", sql("select count(*) from sales_clients where source='torq'")=="2")
    sql("update sales_clients set amount=250000, due_day=20, first_due='2026-11-20', start_date='2026-11-01', needs_review=false")
    pg.goto(BASE+"/comercial/clientes",wait_until="networkidle")
    record("Pedro está para bloquear", row(pg,"Pedro Dono").get_attribute("data-stage")=="to_block")
    row(pg,"Pedro Dono").locator("[data-testid=client-block]").click(); pg.wait_for_timeout(2500)
    pg.goto(BASE+"/comercial/clientes",wait_until="networkidle")
    record("Bloquear suspende a conta no TORQ", prof(of)=="true|Comercial: falta de pagamento", prof(of))
    record("Aparece bloqueado, sem aviso de erro", row(pg,"Pedro Dono").get_attribute("data-stage")=="blocked" and row(pg,"Pedro Dono").locator("[data-testid=client-sync-fail]").count()==0)
    row(pg,"Pedro Dono").locator("summary").click()
    record("Histórico mostra o bloqueio no sistema", "Bloqueado no TORQ AI" in row(pg,"Pedro Dono").locator("[data-testid=client-history]").inner_text(), row(pg,"Pedro Dono").locator("[data-testid=client-history]").inner_text())
    pg.screenshot(path="/tmp/p35-bloqueado.png",full_page=True)
    row(pg,"Pedro Dono").locator("[data-testid=client-unblock]").click(); pg.wait_for_timeout(2500)
    record("Desbloquear libera a conta no TORQ", prof(of)=="false|", prof(of))
    pg.goto(BASE+"/comercial/clientes",wait_until="networkidle")
    row(pg,"Pedro Dono").locator("[data-testid=client-block]").click(); pg.wait_for_timeout(2500)
    pg.goto(BASE+"/comercial/clientes",wait_until="networkidle")
    row(pg,"Pedro Dono").locator("[data-testid=client-pay]").click(); pg.wait_for_timeout(2500)
    pg.goto(BASE+"/comercial/clientes",wait_until="networkidle")
    record("Pagar libera sozinho no TORQ", prof(of)=="false|" and row(pg,"Pedro Dono").get_attribute("data-stage")=="ok", [prof(of), row(pg,"Pedro Dono").get_attribute("data-stage")])
    # suspensa pelo admin por outro motivo: o Comercial não libera
    sql(f"update profiles set suspended=true, suspended_reason='Fraude' where id='{outra}'")
    sql("update sales_clients set blocked_at=now(), blocked_by='Jean' where business_name='Oficina Outra'")
    pg.goto(BASE+"/comercial/clientes",wait_until="networkidle")
    row(pg,"Oficina Outra").locator("[data-testid=client-unblock]").click(); pg.wait_for_timeout(2500)
    pg.goto(BASE+"/comercial/clientes",wait_until="networkidle")
    record("Suspensa por outro motivo continua suspensa", prof(outra)=="true|Fraude", prof(outra))
    f=row(pg,"Oficina Outra").locator("[data-testid=client-sync-fail]")
    record("Mostra que não chegou ao sistema, com Tentar de novo", f.count()==1 and "outro motivo" in f.inner_text() and f.locator("[data-testid=client-sync-retry]").count()==1, f.all_inner_texts())
    pg.screenshot(path="/tmp/p35-erro.png",full_page=True)
    sql(f"update profiles set suspended=false, suspended_reason=null where id='{outra}'")
    f.locator("[data-testid=client-sync-retry]").click(); pg.wait_for_timeout(2500)
    pg.goto(BASE+"/comercial/clientes",wait_until="networkidle")
    record("Tentar de novo resolve e tira o aviso", row(pg,"Oficina Outra").locator("[data-testid=client-sync-fail]").count()==0, sql("select sync_state||coalesce(sync_error,'') from sales_clients where business_name='Oficina Outra'"))
    b.close()
print(f"\n{sum(res)}/{len(res)}"); sys.exit(0 if all(res) else 1)
