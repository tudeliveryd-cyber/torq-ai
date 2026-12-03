# Instalação própria (migração 39): cliente da própria empresa aparece no Painel, sempre ativo,
# sem mensalidade, cobrança, comissão, teste, lembrete ou bloqueio automático. Só o dono marca.
import subprocess, sys, json, urllib.request
from playwright.sync_api import sync_playwright
BASE="http://localhost:3100"
def sql(q):
    r=subprocess.run(["psql","-h","/tmp","-p","5499","-U","postgres","-X","-q","-t","-A","-d","e2e","-c",q],capture_output=True,text=True)
    if r.returncode: print("SQL ERR",r.stderr)
    return r.stdout.strip()
res=[]
def record(n,ok,info=""):
    res.append(ok); print(("PASS " if ok else "FAIL ")+n+("" if ok else f"  [{str(info)[:400]}]"))
sql("truncate auth.users cascade"); sql("truncate sales_clients cascade"); sql("truncate sales_sync"); sql("truncate sales_reps cascade"); sql("delete from sales_products")
adm=sql("insert into auth.users (email, raw_user_meta_data, encrypted_password) values ('adm@p50.test', '{\"full_name\":\"Jean Admin\"}', 'senhaforte123') returning id").splitlines()[0]
sql(f"update profiles set plan_id='business' where id='{adm}'"); sql(f"insert into admins(user_id) values ('{adm}')")
rep=sql("insert into sales_reps(name, active) values ('Lia Vendedora', true) returning id").splitlines()[0]
sql("update sales_config set auto_block=true") 
# um cliente comum atrasado, para comparar com a instalação própria
sql(f"insert into sales_clients(business_name, amount, start_date, due_day, first_due, status, needs_review, rep_id) values ('Cliente Atrasado', 200000, '2026-10-01', 5, '2026-10-05', 'active', false, '{rep}')")
row=lambda pg,n: pg.locator("[data-testid=client-row]",has_text=n)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/opt/pw-browsers/chromium-1243/chrome-linux64/chrome",args=["--no-sandbox"]); c=b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,is_mobile=True); pg=c.new_page()
    pg.goto(BASE+"/entrar",wait_until="networkidle"); pg.fill("input[name=email]","adm@p50.test"); pg.fill("input[name=password]","senhaforte123"); pg.click("button[type=submit]:not([aria-label])"); pg.wait_for_timeout(3000)
    pg.goto(BASE+"/comercial/clientes",wait_until="networkidle")
    pg.click("[data-testid=client-new]")
    f=pg.locator("details:has([data-testid=client-new])")
    f.locator("input[name=business_name]").fill("Tu Delivery (Caixa)"); f.locator("input[name=amount]").fill("150000")
    f.locator("input[name=start_date]").fill("2026-09-01"); f.locator("input[name=due_day]").fill("5")
    f.locator("select[name=rep_id]").select_option(label="Lia Vendedora")
    f.locator("[data-testid=client-own]").select_option("1")
    f.locator("button[type=submit]").click(); pg.wait_for_timeout(2500)
    db=sql("select amount||'|'||own_install||'|'||coalesce(rep_id::text,'-')||'|'||coalesce(trial_until::text,'-') from sales_clients where business_name='Tu Delivery (Caixa)'")
    record("Salva como instalação própria, sem valor, sem vendedor e sem teste", db=="0|true|-|-", db)
    pg.goto(BASE+"/comercial/clientes",wait_until="networkidle"); r=row(pg,"Tu Delivery (Caixa)")
    record("Aparece no Painel como ativo, com a marca Instalação própria", r.count()==1 and r.get_attribute("data-stage")=="own" and "Instalação própria" in r.inner_text(), r.inner_text()[:200] if r.count() else "")
    record("Sem vencimento, Marcar pago nem link de pagamento", r.locator("[data-testid=client-due]").count()==0 and r.locator("[data-testid=client-pay]").count()==0 and "Link de pagamento" not in r.inner_text())
    chip=pg.locator("a",has_text="Instalações próprias").first.inner_text()
    record("Filtro Instalações próprias conta 1", "1" in chip, chip)
    pg.goto(BASE+"/comercial/clientes?f=propria",wait_until="networkidle")
    record("O filtro mostra só a instalação própria", pg.locator("[data-testid=client-row]").count()==1 and row(pg,"Tu Delivery (Caixa)").count()==1)
    # rotina diária: bloqueia o atrasado, nunca a instalação própria
    req=urllib.request.Request(BASE+"/api/cron/comercial",headers={"authorization":"Bearer test-cron-secret"})
    try: out=urllib.request.urlopen(req,timeout=60).read().decode()
    except Exception as e: out=str(e)
    st=sql("select business_name||':'||(blocked_at is not null) from sales_clients order by business_name")
    record("Rotina diária não bloqueia a instalação própria (o atrasado sim)", "Tu Delivery (Caixa):false" in st and "Cliente Atrasado:true" in st, [st,out[:200]])
    record("Nenhuma cobrança ou pagamento da instalação própria", sql("select count(*) from sales_charges h join sales_clients c on c.id=h.client_id where c.own_install")=="0" and sql("select count(*) from sales_client_payments p join sales_clients c on c.id=p.client_id where c.own_install")=="0")
    pg.goto(BASE+"/comercial",wait_until="networkidle")
    txt=pg.locator("body").inner_text()
    record("Resumo do mês não soma a instalação própria na receita", "150.000" not in txt)
    # dono ainda pode bloquear à mão e liberar
    pg.goto(BASE+"/comercial/clientes?f=propria",wait_until="networkidle"); r=row(pg,"Tu Delivery (Caixa)")
    r.locator("[data-testid=client-block-now-box] summary").click(); r.locator("[data-testid=client-block-now]").click(); pg.wait_for_timeout(2500)
    pg.goto(BASE+"/comercial/clientes?f=bloqueados",wait_until="networkidle"); r=row(pg,"Tu Delivery (Caixa)")
    record("Bloqueada à mão mostra só Desbloquear", r.locator("[data-testid=client-unblock]").count()==1 and r.locator("[data-testid=client-pay]").count()==0)
    r.locator("[data-testid=client-unblock]").click(); pg.wait_for_timeout(2500)
    pg.goto(BASE+"/comercial/clientes?f=propria",wait_until="networkidle")
    record("Liberada volta a Instalação própria", row(pg,"Tu Delivery (Caixa)").get_attribute("data-stage")=="own")
    # desmarcar volta a cliente comum
    r=row(pg,"Tu Delivery (Caixa)"); r.locator("summary",has_text="Editar").click()
    r.locator("[data-testid=client-own]").select_option("0"); r.locator("input[name=amount]").fill("90000"); r.locator("button[type=submit]",has_text="Salvar").click(); pg.wait_for_timeout(2500)
    record("Desmarcar volta a ser cliente comum com valor", sql("select own_install||'|'||amount from sales_clients where business_name='Tu Delivery (Caixa)'")=="false|90000", sql("select own_install||chr(124)||amount from sales_clients where business_name='Tu Delivery (Caixa)'"))
    pg.screenshot(path="/tmp/p50.png",full_page=True)
    b.close()
print(f"\n{sum(res)}/{len(res)}"); sys.exit(0 if all(res) else 1)
