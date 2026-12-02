# Painel Araújo Tech: Minha agenda (migração 34). Compromissos do dono + visitas, instalações, vencimentos e fim de teste.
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
# Hoje em Asunción (UTC-3)
today=(datetime.datetime.now(datetime.timezone.utc)-datetime.timedelta(hours=3)).date()
T=today.isoformat(); Y=(today-datetime.timedelta(days=1)).isoformat()
sql("truncate auth.users cascade"); sql("truncate sales_clients cascade"); sql("truncate sales_reps cascade"); sql("delete from sales_products")
def user(email,name):
    return sql(f"insert into auth.users (email, raw_user_meta_data, encrypted_password) values ('{email}', '{{\"full_name\":\"{name}\"}}', 'senhaforte123') returning id").splitlines()[0]
adm=user("dono@p40.test","Dono"); sql(f"insert into admins(user_id) values ('{adm}')")
socio=user("socio@p40.test","Socio"); sql(f"insert into sales_staff(user_id, name) values ('{socio}','Socio')")
r1=sql("insert into sales_reps(name) values ('Marcos') returning id").splitlines()[0]
sql("insert into sales_products(name, connector) values ('TORQ AI','torq')"); pt=sql("select id from sales_products")
sql(f"insert into sales_visits(rep_id,business_name,scheduled_at) values ('{r1}','Taller Visita','{T} 14:00-03')")
sql(f"insert into sales_visits(rep_id,business_name,scheduled_at,kind) values ('{r1}','Taller Instala','{T} 16:00-03','install')")
day=today.day
# Vence hoje (dia de vencimento = hoje, começou mês passado, sem pagamento deste mês)
start=(today.replace(day=1)-datetime.timedelta(days=1)).replace(day=1).isoformat()
c1=sql(f"insert into sales_clients(business_name,amount,start_date,due_day,first_due,product_id,rep_id) values ('Oficina Vence',200000,'{start}',{min(day,28)},'{T}','{pt}','{r1}') returning id").splitlines()[0]
sql(f"insert into sales_clients(business_name,amount,start_date,due_day,product_id,trial_until) values ('Loja Teste',0,'{T}',5,'{pt}','{T}')")
sql(f"insert into sales_clients(business_name,amount,start_date,due_day,first_due,product_id) values ('Oficina Atrasada',100000,'{start}',1,'{Y}','{pt}')")
sql(f"insert into sales_owner_tasks(user_id,title,starts_at) values ('{adm}','Pendente de ontem','{Y} 10:00-03')")
sql(f"insert into sales_owner_tasks(user_id,title,starts_at) values ('{socio}','Coisa do socio','{T} 10:00-03')")
def login(pg,e):
    pg.goto(BASE+"/entrar",wait_until="networkidle"); pg.wait_for_timeout(2500); pg.fill("input[name=email]",e); pg.fill("input[name=password]","senhaforte123"); pg.click("button[type=submit]:not([aria-label])"); pg.wait_for_timeout(3000)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/opt/pw-browsers/chromium-1243/chrome-linux64/chrome",args=["--no-sandbox"])
    pg=b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,is_mobile=True).new_page()
    login(pg,"dono@p40.test"); pg.goto(BASE+"/comercial/minha",wait_until="networkidle")
    nav=pg.get_by_role("link",name="Minha agenda")
    record("Aba Minha agenda no menu, com 1 atrasado", nav.count()>=1 and "1" in nav.first.inner_text(), nav.first.inner_text() if nav.count() else "")
    txt=pg.locator("[data-testid=owner-list]").inner_text()
    record("Mostra visita e instalação dos vendedores", "Taller Visita" in txt and "Taller Instala" in txt, txt)
    record("Mostra o vencimento de hoje", "Vence: Oficina Vence" in txt and "Vence hoje" in txt, txt)
    record("Mostra o fim do teste", "Fim do teste: Loja Teste" in txt, txt)
    record("Não mostra o compromisso do sócio", "Coisa do socio" not in pg.content())
    att=pg.locator("[data-testid=owner-attention]").inner_text()
    record("Atenção: compromisso atrasado e cliente atrasado", "Pendente de ontem" in att and "Oficina Atrasada" in att, att)
    # Novo compromisso
    pg.locator("[data-testid=owner-new] summary").click()
    pg.fill("[data-testid=owner-title]","Reunião com o contador"); pg.select_option("[data-testid=owner-kind]","meeting")
    pg.fill("[data-testid=owner-time]","15:00"); pg.fill("[data-testid=owner-phone]","0981 123 456")
    pg.click("[data-testid=owner-save]"); pg.wait_for_timeout(3000)
    pg.goto(BASE+"/comercial/minha",wait_until="networkidle")
    rows=pg.locator("[data-testid=owner-list] > section > div").all_inner_texts()
    order=[i for i,r in enumerate(rows) if "Taller Visita" in r or "contador" in r or "Taller Instala" in r]
    names=[("V" if "Taller Visita" in rows[i] else "R" if "contador" in rows[i] else "I") for i in order]
    record("Compromisso salvo e na ordem do horário (14h visita, 15h reunião, 16h instalação)", names==["V","R","I"], rows)
    record("Gravado para o dono", sql(f"select count(*) from sales_owner_tasks where user_id='{adm}' and title='Reunião com o contador' and not all_day")=="1")
    pg.screenshot(path="/tmp/p40-minha.png",full_page=True)
    # Marcar feito
    t=pg.locator("[data-testid=owner-list] [data-testid=owner-task]",has_text="contador")
    t.locator("[data-testid=owner-toggle]").click(); pg.wait_for_timeout(2500)
    record("Marcar como feito", sql("select done_at is not null from sales_owner_tasks where title='Reunião com o contador'")=="t")
    # Editar
    pg.goto(BASE+"/comercial/minha",wait_until="networkidle")
    t=pg.locator("[data-testid=owner-list] [data-testid=owner-task]",has_text="contador")
    t.locator("[data-testid=owner-edit]").click(); t.locator("[data-testid=owner-title]").fill("Reunião com o contador (editada)"); t.locator("[data-testid=owner-save]").click(); pg.wait_for_timeout(3000)
    record("Editar", sql("select count(*) from sales_owner_tasks where title='Reunião com o contador (editada)'")=="1")
    # Excluir e desfazer
    pg.goto(BASE+"/comercial/minha",wait_until="networkidle")
    t=pg.locator("[data-testid=owner-list] [data-testid=owner-task]",has_text="editada")
    t.locator("[data-testid=owner-edit]").click(); t.locator("[data-testid=owner-delete]").click(); pg.wait_for_timeout(2500)
    pg.goto(BASE+"/comercial/minha",wait_until="networkidle")
    record("Excluir tira da agenda", "editada" not in pg.locator("[data-testid=owner-list]").inner_text())
    pg.locator("[data-testid=owner-deleted] summary").click(); pg.locator("[data-testid=owner-restore]").first.click(); pg.wait_for_timeout(2500)
    pg.goto(BASE+"/comercial/minha",wait_until="networkidle")
    record("Desfazer traz de volta", "editada" in pg.locator("[data-testid=owner-list]").inner_text())
    # Só os meus
    pg.goto(BASE+"/comercial/minha?f=meus",wait_until="networkidle")
    txt=pg.locator("[data-testid=owner-list]").inner_text()
    record("Filtro Só os meus esconde vendedores e vencimentos", "editada" in txt and "Taller Visita" not in txt and "Vence:" not in txt, txt)
    # Semana e mês
    pg.goto(BASE+"/comercial/minha?v=semana",wait_until="networkidle")
    record("Visão semana", "Semana de" in pg.locator("[data-testid=owner-title-range]").inner_text() and "Hoje ·" in pg.locator("[data-testid=owner-list]").inner_text())
    pg.goto(BASE+"/comercial/minha?v=mes",wait_until="networkidle")
    record("Visão mês mostra o vencimento", "Oficina Vence" in pg.locator("[data-testid=owner-list]").inner_text())
    pg.goto(BASE+"/comercial/minha?v=semana",wait_until="networkidle"); pg.screenshot(path="/tmp/p40-semana.png",full_page=True)
    # Tela própria (sem o menu do Painel), com login e volta para ela depois de entrar
    c2=b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,is_mobile=True); p2=c2.new_page()
    p2.goto(BASE+"/minha-agenda",wait_until="networkidle"); p2.wait_for_timeout(2500)
    record("Tela própria pede login", "/entrar" in p2.url, p2.url)
    p2.fill("input[name=email]","dono@p40.test"); p2.fill("input[name=password]","senhaforte123"); p2.click("button[type=submit]:not([aria-label])"); p2.wait_for_timeout(3500)
    record("Depois do login volta para a Minha agenda", p2.url.rstrip("/").endswith("/minha-agenda"), p2.url)
    record("Tela própria sem o menu do Painel", p2.locator("nav[aria-label=Comercial]").count()==0 and "editada" in p2.locator("[data-testid=owner-list]").inner_text())
    p2.locator("[data-testid=owner-new] summary").click(); p2.fill("[data-testid=owner-title]","Pela tela propria"); p2.fill("[data-testid=owner-time]","18:00"); p2.click("[data-testid=owner-save]"); p2.wait_for_timeout(3000)
    p2.goto(BASE+"/minha-agenda?v=semana",wait_until="networkidle")
    record("Cria e navega pela tela própria", "Pela tela propria" in p2.locator("[data-testid=owner-list]").inner_text() and "/minha-agenda" in p2.locator("a",has_text="Semana").first.get_attribute("href"))
    p2.goto(BASE+"/minha-agenda",wait_until="networkidle"); p2.screenshot(path="/tmp/p40-tela-propria.png",full_page=True)
    # Sócio
    ctx=b.new_context(viewport={"width":390,"height":844},is_mobile=True); ps=ctx.new_page()
    login(ps,"socio@p40.test"); ps.goto(BASE+"/comercial/minha",wait_until="networkidle")
    c=ps.content()
    record("Sócio vê a agenda dele, sem os compromissos do dono", "Coisa do socio" in c and "contador" not in c and "Pendente de ontem" not in c)
    record("Logo do Painel leva ao site da Araújo", ps.locator("[data-testid=painel-logo]").locator("xpath=..").get_attribute("href")=="https://araujotechsistemas.com")
    ctx.route("https://araujotechsistemas.com/**", lambda r: r.fulfill(status=200, body="<h1>Araujo</h1>", content_type="text/html"))
    ps.locator("[data-testid=sales-logout]").click(); ps.wait_for_timeout(3000)
    record("Sair volta para o site da Araújo (não o TORQ)", ps.url.startswith("https://araujotechsistemas.com"), ps.url)
    b.close()
print(f"{sum(res)}/{len(res)}")
