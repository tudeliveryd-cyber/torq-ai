# Painel Araújo Tech: link do dono (migração 36). O dono se cadastra em Vendedores com o tipo "Dono / sócio",
# gera o link e usa a mesma tela do vendedor; logo e saída levam ao site da Araújo, nunca ao TORQ.
# O servidor precisa rodar com SUPABASE_SECRET_KEY=test-service-key.
import subprocess, datetime
from playwright.sync_api import sync_playwright
BASE="http://localhost:3100"
def sql(q):
    r=subprocess.run(["psql","-h","/tmp","-p","5499","-U","postgres","-X","-q","-t","-A","-d","e2e","-c",q],capture_output=True,text=True)
    if r.returncode: print("SQL ERR",r.stderr)
    return r.stdout.strip()
res=[]
def record(n,ok,info=""):
    res.append(ok); print(("PASS " if ok else "FAIL ")+n+("" if ok else f"  [{str(info)[:400]}]"))
sql("truncate auth.users cascade"); sql("truncate sales_clients cascade"); sql("truncate sales_reps cascade")
def user(email,name):
    return sql(f"insert into auth.users (email, raw_user_meta_data, encrypted_password) values ('{email}', '{{\"full_name\":\"{name}\"}}', 'senhaforte123') returning id").splitlines()[0]
adm=user("dono@p42.test","Dono"); sql(f"insert into admins(user_id) values ('{adm}')")
sql("insert into sales_reps(name) values ('Marcos Vendedor')")
def login(pg,e):
    pg.goto(BASE+"/entrar",wait_until="networkidle"); pg.wait_for_timeout(2500); pg.fill("input[name=email]",e); pg.fill("input[name=password]","senhaforte123"); pg.click("button[type=submit]:not([aria-label])"); pg.wait_for_timeout(3000)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/opt/pw-browsers/chromium-1243/chrome-linux64/chrome",args=["--no-sandbox"])
    ctx=b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,is_mobile=True); pg=ctx.new_page()
    login(pg,"dono@p42.test"); pg.goto(BASE+"/comercial/vendedores",wait_until="networkidle")
    pg.locator("[data-testid=rep-new]").click()
    form=pg.locator("details",has=pg.locator("[data-testid=rep-new]"))
    form.locator("input[name=name]").fill("Rodrigo Araújo"); form.locator("[data-testid=rep-role]").select_option("owner")
    form.locator("button[type=submit]").click(); pg.wait_for_timeout(2500)
    record("Dono cadastrado com o tipo Dono", sql("select is_owner from sales_reps where name='Rodrigo Araújo'")=="t")
    record("Vendedor comum continua vendedor", sql("select is_owner from sales_reps where name='Marcos Vendedor'")=="f")
    pg.goto(BASE+"/comercial/vendedores",wait_until="networkidle")
    first=pg.locator("[data-testid=rep-list] > section").first
    record("Dono aparece primeiro, com selo Dono", "Rodrigo" in first.inner_text() and "Dono" in first.inner_text(), first.inner_text())
    first.locator("[data-testid=rep-issue-link]").click(); pg.wait_for_timeout(3000)
    link=first.locator("[data-testid=rep-link]").inner_text().strip()
    record("Gera o link do dono", "/v/" in link, link)
    pg.screenshot(path="/tmp/p42-vendedores.png")
    q=b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,is_mobile=True).new_page()
    q.goto(BASE+link[link.index("/v/"):],wait_until="networkidle")
    record("Link do dono abre sem login, com selo Dueño", q.locator("[data-testid=rep-owner-badge]").count()==1 and "Rodrigo" in q.locator("h1").inner_text())
    record("Logo do link leva ao site da Araújo", q.locator("[data-testid=rep-araujo]").get_attribute("href")=="https://araujotechsistemas.com")
    q.screenshot(path="/tmp/p42-link-dono.png")
    q.locator("[data-testid=rep-new-visit]").click(); q.wait_for_url("**/nueva"); q.wait_for_timeout(1500)
    record("Dono agenda visita/reunião pelo link", q.locator("form").count()>=1)
    # Editar: voltar a vendedor
    pg.goto(BASE+"/comercial/vendedores",wait_until="networkidle")
    sec=pg.locator("[data-testid=rep-list] > section",has_text="Rodrigo")
    sec.locator("summary",has_text="Editar dados").click(); sec.locator("[data-testid=rep-role]").select_option("seller"); sec.locator("button[type=submit]",has_text="Salvar").click(); pg.wait_for_timeout(2500)
    record("Dá para voltar a vendedor", sql("select is_owner from sales_reps where name='Rodrigo Araújo'")=="f")
    b.close()
print(f"{sum(res)}/{len(res)}")
