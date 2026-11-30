import subprocess
from playwright.sync_api import sync_playwright
from lib import sql, record, new_user, BASE, summary
from ui_lib import launch, ctx, body, login, mock_mode
A="Conta sem e-mail (usuário e senha)"
subprocess.run(["bash","/home/claude/torq-ai/tests/e2e/reset.sh"],capture_output=True); mock_mode("ok")
sql("truncate public.admin_customer_drafts")
adm=new_user("adm@p30.test","Jean Carlos"); sql(f"insert into admins(user_id) values ('{adm}')")
with sync_playwright() as p:
    b=launch(p); c=ctx(b,390,844,mobile=True); pg=c.new_page()
    login(pg,"adm@p30.test",wait=None); pg.wait_for_timeout(2500)
    pg.goto(BASE+"/admin/usuarios/novo",wait_until="networkidle")
    f=pg.locator("[data-testid=create-customer]")
    pg.click("[data-testid=login-mode-username]")
    record(A,"Opção Sem e-mail mostra o campo Usuário", f.locator("[data-testid=customer-username]").is_visible() and not f.locator("input[name=email]").is_visible(), "")
    f.locator("input[name=name]").fill("Ramón Benítez"); f.locator("[data-testid=customer-username]").fill("Procar Santa Rita")
    f.locator("button[type=submit]").first.click(); pg.wait_for_timeout(1500)
    record(A,"Usuário com espaço vira procarsantarita; sem senha avisa", "senha é obrigatória" in body(pg) or f.locator("[data-testid=customer-password]").evaluate("e=>!e.validity.valid"), "")
    f.locator("[data-testid=customer-password]").fill("procar2026")
    f.locator("input[value=caminhoes]").check(); f.locator("input[value=motos]").uncheck()
    f.locator("[data-testid=shop-name]").fill("Procar Auto Center"); f.locator("input[name=shop_city]").fill("Santa Rita"); f.locator("input[name=shop_phone]").fill("0985816032")
    f.locator("button[type=submit]").first.click(); pg.wait_for_timeout(4500)
    em=sql("select email from auth.users where email like '%@usuarios.torqaiassist.com'").strip()
    record(A,"Conta criada com usuário (login interno)", em=="procarsantarita@usuarios.torqaiassist.com" and "usuário procarsantarita" in body(pg), em+" | "+body(pg)[-160:])
    record(A,"Oficina sem e-mail interno", sql("select coalesce(email,'') from workshops where name='Procar Auto Center'").strip()=="", "")
    # usuário repetido
    pg.goto(BASE+"/admin/usuarios/novo",wait_until="networkidle"); f=pg.locator("[data-testid=create-customer]")
    pg.click("text=Limpar") if pg.locator("[data-testid=draft-restored]").count() else None
    pg.click("[data-testid=login-mode-username]"); f.locator("input[name=name]").fill("Outro"); f.locator("[data-testid=customer-username]").fill("procarsantarita"); f.locator("[data-testid=customer-password]").fill("outra1234")
    f.locator("button[type=submit]").first.click(); pg.wait_for_timeout(2500)
    record(A,"Usuário repetido avisa", "Esse usuário já existe" in body(pg), "")
    # entrar com usuário (maiúscula e acento ignorados)
    c2=ctx(b,390,844,locale="es-PY",mobile=True); q=c2.new_page()
    q.goto(BASE+"/entrar",wait_until="networkidle")
    record(A,"Tela de entrar pede correo o usuario", "usuario" in q.locator("label").first.inner_text().lower() or "usuário" in q.locator("label").first.inner_text().lower(), q.locator("label").first.inner_text())
    q.fill("input[name=email]","ProcarSantaRita"); q.fill("input[name=password]","procar2026"); q.click("button[type=submit]"); q.wait_for_timeout(3000)
    record(A,"Entra com o usuário", "/painel" in q.url, q.url)
    q.goto(BASE+"/conta",wait_until="networkidle")
    record(A,"Cuenta mostra Usuario: procarsantarita", q.locator("input[value=procarsantarita]").count()==1, "")
    c2.close()
    # senha errada e recuperar
    c3=ctx(b,390,844,locale="es-PY",mobile=True); r=c3.new_page(); r.goto(BASE+"/entrar",wait_until="networkidle")
    r.fill("input[name=email]","procarsantarita"); r.fill("input[name=password]","errada999"); r.click("button[type=submit]"); r.wait_for_timeout(2000)
    record(A,"Senha errada: mensagem clara", "usuario o contraseña incorrectos" in body(r).lower(), "")
    r.goto(BASE+"/recuperar-senha",wait_until="networkidle")
    if r.locator("input[name=email]").count():
        r.locator("input[name=email]").evaluate("e=>e.type='text'"); r.fill("input[name=email]","procarsantarita"); r.click("button[type=submit]"); r.wait_for_timeout(1500)
        record(A,"Recuperar senha com usuário: orienta pedir ao suporte", "soporte" in body(r).lower() and "usuario" in body(r).lower(), body(r)[:200])
    c3.close()
    # admin define nova senha
    uid=sql("select id from auth.users where email='procarsantarita@usuarios.torqaiassist.com'").strip()
    pg.goto(BASE+f"/admin/usuarios/{uid}",wait_until="networkidle")
    record(A,"Ficha mostra conta sem e-mail", "Usuário: procarsantarita (conta sem e-mail)" in body(pg) and pg.locator("[data-testid=access-generate]").count()==0, "")
    pg.fill("[data-testid=set-password]","novasenha77"); pg.locator("[data-testid=set-password]").locator("xpath=ancestor::form").locator("button[type=submit]").click(); pg.wait_for_timeout(2500)
    c4=ctx(b,390,844,locale="es-PY",mobile=True); s4=c4.new_page(); login(s4,"procarsantarita","novasenha77",wait=None); s4.wait_for_timeout(3000)
    record(A,"Admin troca a senha e o cliente entra com a nova", "/painel" in s4.url, s4.url)
    # e-mail normal continua funcionando
    c5=ctx(b,390,844,mobile=True); s5=c5.new_page(); login(s5,"adm@p30.test",wait=None); s5.wait_for_timeout(2500)
    record(A,"Login com e-mail continua normal", "/painel" in s5.url or "/admin" in s5.url, s5.url)
    b.close()
summary()
