import subprocess, re, urllib.parse
from PIL import Image
from playwright.sync_api import sync_playwright
from lib import sql, record, new_user, grant_plan, BASE, summary
from ui_lib import launch, ctx, body, login, mock_mode
A="Pagos, fotos, recordatorio"
subprocess.run(["bash","/home/claude/torq-ai/tests/e2e/reset.sh"],capture_output=True); mock_mode("ok")
adm=new_user("adm@p25.test","Adm"); sql(f"insert into admins(user_id) values ('{adm}')")
dono=new_user("dono@p25.test","Dono","workshop","light"); grant_plan(dono,"moto_carro")
staff=new_user("staff@p25.test","Staff")
ws=sql(f"insert into workshops (name, owner_id) values ('Taller Araujo', '{dono}') returning id").splitlines()[0]
sql(f"insert into workshop_members (workshop_id, user_id, role) values ('{ws}', '{staff}', 'staff')")
cl=sql(f"insert into clients (workshop_id, name, phone) values ('{ws}', 'Maria Gomez', '0982 086 171') returning id").splitlines()[0]
v=sql(f"insert into shop_vehicles (workshop_id, client_id, make, model, year) values ('{ws}', '{cl}', 'Toyota', 'Hilux', 2018) returning id").splitlines()[0]
o=sql(f"insert into service_orders (workshop_id, client_id, vehicle_id, number, created_by) values ('{ws}', '{cl}', '{v}', 0, '{dono}') returning id").splitlines()[0]
sql(f"insert into service_order_items (workshop_id, order_id, kind, description, quantity, unit_price) values ('{ws}', '{o}', 'labor', 'Cambio de aceite', 1, 300000)")
sql(f"insert into appointments (workshop_id, title, starts_at, ends_at, client_id) values ('{ws}', 'Revisión', now() + interval '30 minutes', now() + interval '90 minutes', '{cl}')")
Image.effect_noise((4000,3000),60).convert("RGB").save("/tmp/foto-os.jpg",quality=95)
Image.new("RGB",(800,600),"#3366AA").save("/tmp/foto-os2.jpg")
waurls=[]
with sync_playwright() as p:
    b=launch(p); c=ctx(b,390,844,locale="es-PY",mobile=True); pg=c.new_page()
    login(pg,"dono@p25.test",wait=None); pg.wait_for_timeout(3000)
    pg.goto(BASE+f"/oficina/os/{o}",wait_until="networkidle")
    sec=pg.locator("[data-testid=order-payments]")
    record(A,"OS sem pagamento: Pendiente e saldo = total", sec.get_attribute("data-status")=="pending" and "300.000" in pg.locator("[data-testid=payment-balance]").inner_text(), "")
    pg.fill("[data-testid=payment-amount]","100000"); pg.select_option("[data-testid=payment-method]","transfer"); pg.click("[data-testid=payment-add]"); pg.wait_for_timeout(2500)
    pg.goto(BASE+f"/oficina/os/{o}",wait_until="networkidle")
    record(A,"Pago parcial: saldo 200.000", pg.locator("[data-testid=order-payments]").get_attribute("data-status")=="partial" and "200.000" in pg.locator("[data-testid=payment-balance]").inner_text() and "Transferencia" in pg.locator("[data-testid=order-payments]").inner_text(), pg.locator("[data-testid=payment-balance]").inner_text())
    # por cobrar só quando pronta/entregue
    sql(f"update service_orders set status='delivered' where id='{o}'")
    pg.goto(BASE+"/oficina",wait_until="networkidle")
    rec=pg.locator("[data-testid=receivables]")
    record(A,"Por cobrar mostra a OS entregue com saldo", pg.locator("[data-testid=receivable-row]").count()==1 and "200.000" in rec.inner_text(), rec.inner_text()[:160])
    href=pg.locator("[data-testid=receivable-whatsapp]").get_attribute("href"); txt=urllib.parse.unquote(href.split("text=",1)[1])
    record(A,"Cobrar por WhatsApp: número e saldo", href.startswith("https://wa.me/595982086171") and "200.000" in txt and "OS n.º 1" in txt, txt[:140])
    pg.screenshot(path="/tmp/audit/shots/p25-inicio.png", full_page=True)
    # pagar o resto
    pg.goto(BASE+f"/oficina/os/{o}",wait_until="networkidle")
    record(A,"Valor sugerido = saldo", pg.locator("[data-testid=payment-amount]").input_value()=="200000", pg.locator("[data-testid=payment-amount]").input_value())
    pg.click("[data-testid=payment-add]"); pg.wait_for_timeout(2500); pg.goto(BASE+f"/oficina/os/{o}",wait_until="networkidle")
    record(A,"Quitado: Pagado e sem formulário", pg.locator("[data-testid=order-payments]").get_attribute("data-status")=="paid" and pg.locator("[data-testid=payment-amount]").count()==0, "")
    pg.goto(BASE+"/oficina",wait_until="networkidle"); record(A,"Sai do Por cobrar", pg.locator("[data-testid=receivable-row]").count()==0, "")
    # fotos (OS entregue continua aceitando)
    pg.goto(BASE+f"/oficina/os/{o}",wait_until="networkidle")
    pg.set_input_files("[data-testid=photo-input]",["/tmp/foto-os.jpg","/tmp/foto-os2.jpg"]); pg.wait_for_timeout(8000)
    pg.goto(BASE+f"/oficina/os/{o}",wait_until="networkidle")
    n=pg.locator("[data-testid=photo-item]").count(); sizes=sql(f"select count(*) from service_order_photos where order_id='{o}'")
    record(A,"Duas fotos enviadas (uma de 12 MP reduzida)", n==2 and sizes=="2", f"tela={n} banco={sizes}")
    loaded=pg.evaluate("Array.from(document.querySelectorAll('[data-testid=photo-item] img')).every(i=>i.complete && i.naturalWidth>0)")
    record(A,"Fotos carregam na OS", loaded, "")
    pg.locator("[data-testid=photo-toggle]").nth(1).click(); pg.wait_for_timeout(2000)
    record(A,"Ocultar foto para o cliente", sql(f"select count(*) from service_order_photos where order_id='{o}' and not show_client")=="1", "")
    pg.screenshot(path="/tmp/audit/shots/p25-os.png", full_page=True)
    # staff não exclui pagamento
    c2=ctx(b,390,844,locale="es-PY",mobile=True); s2=c2.new_page(); login(s2,"staff@p25.test",wait=None); s2.wait_for_timeout(3000)
    s2.goto(BASE+f"/oficina/os/{o}",wait_until="networkidle")
    record(A,"Funcionário não vê excluir pagamento", s2.locator("[data-testid=payment-remove]").count()==0 and s2.locator("[data-testid=payment-row]").count()==2, "")
    s2.goto(BASE+"/oficina",wait_until="networkidle"); record(A,"Funcionário não vê Por cobrar", s2.locator("[data-testid=receivables]").count()==0, "")
    c2.close()
    r=subprocess.run(["psql","-h","/tmp","-p","5499","-U","postgres","-d","e2e","-tAc",f"set role authenticated; select set_config('request.jwt.claim.sub','{staff}',false); delete from service_order_payments where order_id='{o}' returning id"],capture_output=True,text=True)
    record(A,"Banco: funcionário não apaga pagamento", sql(f"select count(*) from service_order_payments where order_id='{o}'")=="2", r.stdout.strip()[:40])
    # link público com fotos visíveis
    pg.goto(BASE+f"/oficina/os/{o}",wait_until="networkidle")
    sql(f"update service_orders set status='in_progress' where id='{o}'")
    pg.route(re.compile(r"https://wa\.me/.*"), lambda route: (waurls.append(route.request.url), route.fulfill(status=200, body="wa")))
    pg.goto(BASE+f"/oficina/os/{o}",wait_until="networkidle"); pg.click("[data-testid=quote-whatsapp]"); pg.wait_for_timeout(3000)
    txt=urllib.parse.unquote(waurls[-1].split("text=",1)[1]); link=re.search(r"https?://\S+/p/\S+",txt).group(0)
    q=c.new_page(); q.goto(link,wait_until="networkidle")
    imgs=q.locator("[data-testid=public-photos] img").count()
    ok=q.evaluate("Array.from(document.querySelectorAll('[data-testid=public-photos] img')).every(i=>i.complete && i.naturalWidth>0)")
    record(A,"Link do cliente mostra só a foto visível", imgs==1 and ok, f"imgs={imgs} ok={ok}")
    q.screenshot(path="/tmp/audit/shots/p25-publico.png", full_page=True)
    # excluir foto
    pg.goto(BASE+f"/oficina/os/{o}",wait_until="networkidle"); pg.locator("[data-testid=photo-remove]").first.click(); pg.wait_for_timeout(2500)
    record(A,"Excluir foto", sql(f"select count(*) from service_order_photos where order_id='{o}'")=="1", "")
    # agenda
    pg.goto(BASE+"/oficina/agenda",wait_until="networkidle")
    a=pg.locator("[data-testid=appt-remind]")
    h=a.first.get_attribute("href") if a.count() else ""; txt=urllib.parse.unquote(h.split("text=",1)[1]) if h else ""
    record(A,"Agenda: Recordar por WhatsApp", h.startswith("https://wa.me/595982086171") and "Revisión" in txt and "Taller Araujo" in txt, txt[:140])
    pg.screenshot(path="/tmp/audit/shots/p25-agenda.png", full_page=True)
    c.close(); b.close()
summary()
