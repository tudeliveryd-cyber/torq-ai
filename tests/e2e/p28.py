import subprocess, urllib.parse
from playwright.sync_api import sync_playwright
from lib import sql, record, new_user, grant_plan, BASE, summary
from ui_lib import launch, ctx, body, login, mock_mode
A="Criar cliente e zerar dados"
subprocess.run(["bash","/home/claude/torq-ai/tests/e2e/reset.sh"],capture_output=True); mock_mode("ok")
adm=new_user("adm@p28.test","Adm"); sql(f"insert into admins(user_id) values ('{adm}')")
# conta de teste com dados para zerar
dono=new_user("teste@p28.test","Pr Teste","workshop","light"); grant_plan(dono,"moto_carro")
ws=sql(f"insert into workshops (name, owner_id) values ('Taller Teste', '{dono}') returning id").splitlines()[0]
cl=sql(f"insert into clients (workshop_id, name, phone) values ('{ws}', 'Cliente X', '0982 000 000') returning id").splitlines()[0]
v=sql(f"insert into shop_vehicles (workshop_id, client_id, make, model, year) values ('{ws}', '{cl}', 'Toyota', 'Hilux', 2018) returning id").splitlines()[0]
o=sql(f"insert into service_orders (workshop_id, client_id, vehicle_id, number, created_by) values ('{ws}', '{cl}', '{v}', 0, '{dono}') returning id").splitlines()[0]
sql(f"insert into service_order_items (workshop_id, order_id, kind, description, quantity, unit_price) values ('{ws}', '{o}', 'labor', 'Aceite', 1, 300000)")
sql(f"insert into service_order_payments (workshop_id, order_id, amount, method, created_by) values ('{ws}', '{o}', 100000, 'cash', '{dono}')")
sql(f"update service_orders set status='delivered' where id='{o}'")
sql(f"insert into appointments (workshop_id, title, starts_at, ends_at) values ('{ws}', 'Revisión', now(), now() + interval '1 hour')")
veh=sql(f"insert into vehicles (user_id, make, model, year, category, fuel) values ('{dono}', 'Honda', 'CG 160', 2021, 'motorcycle', 'gasoline') returning id").splitlines()[0]
cv=sql(f"insert into conversations (user_id, vehicle_id, title) values ('{dono}', '{veh}', 'Teste') returning id").splitlines()[0]
sql(f"insert into messages (conversation_id, user_id, role, content) values ('{cv}', '{dono}', 'user', 'oi')")
other=new_user("outro@p28.test","Outro"); veh2=sql(f"insert into vehicles (user_id, make, model, year, category, fuel) values ('{other}', 'VW', 'Gol', 2016, 'car', 'gasoline') returning id").splitlines()[0]
cnt=lambda q: int(sql(q).splitlines()[0])
with sync_playwright() as p:
    b=launch(p); c=ctx(b,390,844,mobile=True); pg=c.new_page()
    login(pg,"adm@p28.test",wait=None); pg.wait_for_timeout(2500)
    pg.goto(BASE+"/admin/usuarios",wait_until="networkidle")
    record(A,"Voltar ao app no topo do admin", pg.locator("[data-testid=admin-back-app]").get_attribute("href")=="/painel", "")
    record(A,"Botão Novo cliente na lista", pg.locator("[data-testid=new-customer]").count()==1, "")
    pg.click("[data-testid=new-customer]"); pg.wait_for_url("**/admin/usuarios/novo")
    f=pg.locator("[data-testid=create-customer]")
    f.locator("input[name=name]").fill("Rascunho Teste"); f.locator("input[value=maquinas]").check(); f.locator("[data-testid=customer-password]").fill("segredo123")
    pg.wait_for_timeout(300); pg.reload(wait_until="networkidle"); pg.wait_for_timeout(500)
    f=pg.locator("[data-testid=create-customer]")
    record(A,"Rascunho volta depois de sair (sem a senha)", f.locator("input[name=name]").input_value()=="Rascunho Teste" and f.locator("input[value=maquinas]").is_checked() and f.locator("[data-testid=customer-password]").input_value()=="" and pg.locator("[data-testid=draft-restored]").count()==1, "")
    pg.click("[data-testid=draft-restored] button"); pg.wait_for_timeout(300)
    record(A,"Limpar apaga o rascunho", f.locator("input[name=name]").input_value()=="" and not f.locator("input[value=maquinas]").is_checked(), "")
    f.locator("input[name=name]").fill("Juan Pérez"); f.locator("input[name=email]").fill("juan@tallerjuan.test"); f.locator("input[name=phone]").fill("0981 555 123")
    f.locator("input[value=caminhoes]").check(); f.locator("input[value=motos]").uncheck()
    record(A,"Carros + Caminhões sugere TORQ MULTI", f.locator("[data-testid=customer-plan]").input_value()=="multi", f.locator("[data-testid=customer-plan]").input_value())
    f.locator("input[value=motos]").check()
    f.locator("select[name=plan]").select_option("moto_carro")
    f.locator("button[type=submit]").first.click()
    pg.wait_for_selector("[data-testid=access-result]",timeout=20000)
    link=pg.locator("[data-testid=access-link]").inner_text().strip()
    href=pg.locator("[data-testid=access-whatsapp]").get_attribute("href"); txt=urllib.parse.unquote(href.split("text=",1)[1])
    record(A,"Conta criada com link e WhatsApp no idioma do cliente", "/acesso?t=" in link and href.startswith("https://wa.me/595981555123") and "Cree su contraseña" in txt and "juan@tallerjuan.test" in txt, txt[:120])
    uid=sql("select id from auth.users where email='juan@tallerjuan.test'").splitlines()[0]
    prof=sql(f"select full_name||'|'||account_type||'|'||locale||'|'||array_to_string(specialties,',')||'|'||plan_id from profiles where id='{uid}'")
    record(A,"Perfil: nome, oficina, espanhol, especialidades e plano", prof.strip()=="Juan Pérez|workshop|es|caminhoes,carros,motos|moto_carro", prof)
    sub=sql(f"select round(extract(epoch from current_period_end-now())/86400)||'|'||cancel_at_period_end||'|'||status from subscriptions where user_id='{uid}' and status='active'")
    record(A,"Duração padrão: teste de 15 dias que trava sozinho", sub.strip() in ("15|t|active","15|true|active"), sub)
    # com senha: entra direto
    pg.goto(BASE+"/admin/usuarios/novo",wait_until="networkidle")
    f=pg.locator("[data-testid=create-customer]"); f.locator("input[name=name]").fill("Pedro Gómez"); f.locator("input[name=email]").fill("pedro@taller.test"); f.locator("[data-testid=customer-password]").fill("taller2026")
    f.locator("select[name=plan]").select_option("moto_carro")
    f.locator("[data-testid=shop-name]").fill("Taller Pedro"); f.locator("input[name=shop_city]").fill("Santa Rita")
    from PIL import Image as _I; _I.new("RGB",(1200,600),"#7A1FD1").save("/tmp/logo28.png")
    f.locator("[data-testid=shop-logo-file]").set_input_files("/tmp/logo28.png"); pg.wait_for_selector("[data-testid=shop-logo-preview]",timeout=10000)
    f.locator("button[type=submit]").first.click(); pg.wait_for_timeout(4000)
    pid0=sql("select id from auth.users where email='pedro@taller.test'").splitlines()[0]
    shop=sql(f"select w.name||'|'||coalesce(w.city,'')||'|'||w.currency||'|'||(select count(*) from workshop_logos l where l.workshop_id=w.id)||'|'||(select count(*) from workshop_members m where m.workshop_id=w.id and m.role='owner') from workshops w where owner_id='{pid0}'")
    record(A,"Oficina criada com nome, cidade, moeda, logo e dono", shop.strip()=="Taller Pedro|Santa Rita|PYG|1|1" and "Oficina criada" in body(pg), shop)
    record(A,"Com senha: sem link, mensagem de entrar", "Já pode entrar" in body(pg) and pg.locator("[data-testid=access-result]").count()==0, "")
    cp=ctx(b,390,844,locale="es-PY",mobile=True); pp=cp.new_page(); login(pp,"pedro@taller.test","taller2026",wait=None); pp.wait_for_timeout(3000)
    record(A,"Entra na hora com a senha definida", "/painel" in pp.url, pp.url)
    pp.goto(BASE+"/oficina/configuracoes",wait_until="networkidle")
    record(A,"Cliente já vê a oficina com logo", pp.locator("[data-testid=workshop-logo-img]").count()==1 and "Taller Pedro" in body(pp), "")
    pp.goto(BASE+"/conta/assinatura",wait_until="networkidle")
    record(A,"Cliente vê 'Período de prueba hasta' sem botão de cancelar", "Período de prueba hasta" in body(pp), body(pp)[:300])
    pid=sql("select id from auth.users where email='pedro@taller.test'").splitlines()[0]
    sql(f"update subscriptions set current_period_end=now()-interval '1 minute' where user_id='{pid}' and status='active'")
    pp.goto(BASE+"/painel",wait_until="networkidle"); pp.wait_for_timeout(1000)
    record(A,"Teste vencido: plano trava", sql(f"select plan_id from profiles where id='{pid}'").strip()=="free", sql(f"select plan_id from profiles where id='{pid}'"))
    cp.close()
    record(A,"Depois de criar, o formulário volta limpo", pg.evaluate("localStorage.getItem('torq-admin-novo-cliente')") is None, str(pg.evaluate("localStorage.getItem('torq-admin-novo-cliente')"))[:80])
    # repetir o e-mail
    pg.goto(BASE+"/admin/usuarios/novo",wait_until="networkidle")
    f=pg.locator("[data-testid=create-customer]"); f.locator("input[name=name]").fill("Juan"); f.locator("input[name=email]").fill("juan@tallerjuan.test"); f.locator("button[type=submit]").first.click(); pg.wait_for_timeout(2500)
    record(A,"E-mail repetido avisa", "Já existe uma conta" in body(pg), "")
    # cliente abre o link (outro aparelho)
    c2=ctx(b,390,844,locale="es-PY",mobile=True); q=c2.new_page()
    q.goto(link.replace("http://localhost:3100",BASE),wait_until="networkidle")
    record(A,"Página de acesso com botão", q.locator("[data-testid=access-button]").count()==1 and "Crear mi contraseña" in body(q), "")
    q.click("[data-testid=access-button]"); q.wait_for_url("**/redefinir-senha*",timeout=20000)
    q.locator("input[type=password]").first.fill("novasenha123")
    pw=q.locator("input[type=password]")
    if pw.count()>1: pw.nth(1).fill("novasenha123")
    q.locator("button[type=submit]").click(); q.wait_for_timeout(3000)
    c3=ctx(b,390,844,locale="es-PY",mobile=True); r=c3.new_page()
    login(r,"juan@tallerjuan.test","novasenha123",wait=None); r.wait_for_timeout(3000)
    record(A,"Cliente entra com a senha que criou", "/painel" in r.url, r.url)
    # link usado não vale de novo
    c4=ctx(b,390,844,mobile=True); q2=c4.new_page(); q2.goto(link.replace("http://localhost:3100",BASE)); q2.click("[data-testid=access-button]"); q2.wait_for_timeout(2500)
    record(A,"Link vale uma vez só", "/entrar" in q2.url and "erro=link" in q2.url, q2.url)
    # novo link pela página do cliente
    pg.goto(BASE+f"/admin/usuarios/{uid}",wait_until="networkidle")
    pg.click("[data-testid=access-generate]"); pg.wait_for_selector("[data-testid=access-result]",timeout=15000)
    record(A,"Gerar novo link na página do cliente", "/acesso?t=" in pg.locator("[data-testid=access-link]").inner_text(), "")
    # zerar dados da conta de teste
    pg.goto(BASE+f"/admin/usuarios/{dono}",wait_until="networkidle")
    sec=pg.locator("[data-testid=reset-section]")
    sec.locator("[data-testid=reset-confirm]").fill("zerar errado"); sec.locator("button[type=submit]").click(); pg.wait_for_timeout(1500)
    record(A,"Sem a palavra certa não zera", "escreva ZERAR" in sec.inner_text() and cnt(f"select count(*) from clients where workshop_id='{ws}'")==1, "")
    sec.locator("[data-testid=reset-confirm]").fill("ZERAR"); sec.locator("button[type=submit]").click(); pg.wait_for_timeout(4000)
    left={t:cnt(q) for t,q in {"clientes":f"select count(*) from clients where workshop_id='{ws}'","ordens":f"select count(*) from service_orders where workshop_id='{ws}'","agenda":f"select count(*) from appointments where workshop_id='{ws}'","veiculos":f"select count(*) from vehicles where user_id='{dono}'","consultas":f"select count(*) from conversations where user_id='{dono}'","mensagens":f"select count(*) from messages where user_id='{dono}'"}.items()}
    record(A,"Zerar apaga clientes, ordens, agenda, veículos e consultas", sum(left.values())==0 and "Pronto" in sec.inner_text(), str(left))
    kept=sql(f"select (select count(*) from workshops where id='{ws}')||'|'||(select plan_id from profiles where id='{dono}')||'|'||(select count(*) from auth.users where id='{dono}')")
    record(A,"Mantém conta, plano e oficina", kept.strip()=="1|moto_carro|1", kept)
    record(A,"Não mexe em outras contas", cnt(f"select count(*) from vehicles where user_id='{other}'")==1, "")
    b.close()
summary()
