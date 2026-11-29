import subprocess, re, urllib.parse
from playwright.sync_api import sync_playwright
from lib import sql, record, new_user, grant_plan, BASE, summary
from ui_lib import launch, ctx, body, login, mock_mode
A="Cliente WhatsApp"
subprocess.run(["bash","/home/claude/torq-ai/tests/e2e/reset.sh"],capture_output=True); mock_mode("ok")
adm=new_user("adm@p23.test","Adm"); sql(f"insert into admins(user_id) values ('{adm}')")
dono=new_user("dono@p23.test","Dono Oficina","workshop","light"); grant_plan(dono,"carros")
ws=sql(f"insert into workshops (name, owner_id, phone) values ('Taller Araujo', '{dono}', '0983 222 333') returning id").splitlines()[0]
import base64, io
from PIL import Image, ImageDraw
im=Image.new("RGB",(200,200),"#0E5AA7"); d=ImageDraw.Draw(im); d.ellipse((30,30,170,170),fill="#FFC21A"); d.rectangle((85,60,115,140),fill="#0E5AA7")
buf=io.BytesIO(); im.save(buf,"PNG"); logo="data:image/png;base64,"+base64.b64encode(buf.getvalue()).decode()
sql(f"insert into workshop_logos (workshop_id, data) values ('{ws}', '{logo}')")
cl=sql(f"insert into clients (workshop_id, name, phone) values ('{ws}', 'Maria Gomez', '0982 086 171') returning id").splitlines()[0]
v=sql(f"insert into shop_vehicles (workshop_id, client_id, make, model, year, plate) values ('{ws}', '{cl}', 'Toyota', 'Hilux', 2018, 'ABC123') returning id").splitlines()[0]
o=sql(f"insert into service_orders (workshop_id, client_id, vehicle_id, number, created_by, complaint, notes) values ('{ws}', '{cl}', '{v}', 0, '{dono}', 'Ruido en ralenti', 'NOTA INTERNA SECRETA') returning id").splitlines()[0]
sql(f"insert into service_order_items (workshop_id, order_id, kind, description, quantity, unit_price) values ('{ws}', '{o}', 'labor', 'Cambio de aceite', 1, 150000), ('{ws}', '{o}', 'part', 'Filtro', 2, 50000)")
# banco: equipe não consegue marcar aprovado direto
r=subprocess.run(["psql","-h","/tmp","-p","5499","-U","postgres","-d","e2e","-tAc",f"set role authenticated; select set_config('request.jwt.claim.sub','{dono}',false); update service_orders set quote_status='approved' where id='{o}'"],capture_output=True,text=True)
record(A,"Banco: equipe não marca 'aprovado' por conta própria", "quote_protected" in r.stderr, (r.stderr or r.stdout)[:80])
waurls=[]
def stub(route): waurls.append(route.request.url); route.fulfill(status=200, body="wa", content_type="text/plain")
with sync_playwright() as p:
    b=launch(p); c=ctx(b,390,844,locale="es-PY",mobile=True); pg=c.new_page()
    pg.route(re.compile(r"https://wa\.me/.*"), stub)
    login(pg,"dono@p23.test",wait=None); pg.wait_for_timeout(3000)
    pg.goto(BASE+f"/oficina/os/{o}",wait_until="networkidle")
    record(A,"Card do cliente aparece na OS", pg.locator("[data-testid=share-card]").count()==1 and pg.locator("[data-testid=quote-status]").get_attribute("data-status")=="none", "")
    pg.screenshot(path="/tmp/audit/shots/p23-os-antes.png", full_page=True)
    pg.click("[data-testid=quote-whatsapp]"); pg.wait_for_timeout(3500)
    u=waurls[-1] if waurls else ""
    txt=urllib.parse.unquote(u.split("text=",1)[-1]) if u else ""
    tok=sql(f"select quote_token from service_orders where id='{o}'")
    record(A,"WhatsApp abre no número do cliente (595…)", u.startswith("https://wa.me/595982086171?"), u[:60])
    m=re.search(r"(https?://\S+/p/taller-araujo/([0-9A-Za-z]{22}))", txt)
    def b62(u):
        n=int(u.replace("-",""),16); A="0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"; s=""
        while n: s=A[n%62]+s; n//=62
        return s.rjust(22,"0")
    record(A,"Mensagem com total e link curto com o nome da oficina", "Maria" in txt and "250.000" in txt and m is not None and m.group(2)==b62(tok), txt[:200])
    record(A,"Status vira 'aguardando'", sql(f"select quote_status from service_orders where id='{o}'")=="pending", "")
    link=m.group(1) if m else f"{BASE}/orcamento/{tok}"
    # cliente sem login
    c2=ctx(b,390,844,mobile=True); q=c2.new_page(); q.goto(link,wait_until="networkidle"); t=body(q)
    record(A,"Página pública abre sem login, em espanhol (oficina PY)", "Presupuesto" in t and "Taller Araujo" in t and "Cambio de aceite" in t and q.locator("[data-testid=public-total]").inner_text().find("250.000")>=0, t[:120])
    record(A,"Página pública não mostra observação interna", "NOTA INTERNA" not in t and "0982" not in t, "")
    q.screenshot(path="/tmp/audit/shots/p23-publico.png", full_page=True)
    q.click("[data-testid=public-approve]"); q.wait_for_timeout(800)
    record(A,"Sem nome não aprova", sql(f"select quote_status from service_orders where id='{o}'")=="pending", "")
    q.fill("#qname","Maria Gomez"); q.click("[data-testid=public-approve]"); q.wait_for_url("**r=ok*",timeout=15000); q.wait_for_timeout(500)
    record(A,"Cliente aprova: registrado com nome e total", sql(f"select quote_status||'|'||quote_response_name||'|'||quote_response_total from service_orders where id='{o}'")=="approved|Maria Gomez|250000.00", body(q)[:200])
    q.screenshot(path="/tmp/audit/shots/p23-aprovado.png", full_page=True)
    r=q.request.post(BASE+"/orcamento/"+tok); 
    rr=sql(f"select respond_quote('{tok}','rejected','Outro')")
    record(A,"Depois de respondido não muda de novo", rr=="already" and sql(f"select quote_status from service_orders where id='{o}'")=="approved", rr)
    rr=sql("select respond_quote(gen_random_uuid(),'approved','X Y')")
    record(A,"Token inválido: not_found", rr=="not_found", rr)
    q.goto(BASE+f"/orcamento/{tok}",wait_until="networkidle"); record(A,"Link longo antigo continua abrindo", "Aprobado por Maria" in body(q) or "aprobado por Maria" in body(q), "")
    og=q.request.get(link+"/opengraph-image"); record(A,"Prévia (imagem) do link para o WhatsApp", og.status==200 and og.headers.get("content-type","").startswith("image/png") and len(og.body())>20000, f"{og.status} {len(og.body())}")
    open("/tmp/audit/shots/p23-og.png","wb").write(og.body())
    q.goto(BASE+"/p/x/ZZZZZZZZZZZZZZZZZZZZZZ"); record(A,"Código inválido: 404", "404" in body(q) or "encontr" in body(q).lower(), "")
    q.goto(BASE+"/orcamento/00000000-0000-4000-8000-000000000000"); record(A,"Link inexistente: 404", "404" in body(q) or "encontr" in body(q).lower(), body(q)[:60])
    pg.goto(BASE+f"/oficina/os/{o}",wait_until="networkidle")
    record(A,"Oficina vê 'Aprobado por Maria Gomez'", pg.locator("[data-testid=quote-status]").get_attribute("data-status")=="approved" and "Maria Gomez" in body(pg), "")
    # total muda depois da aprovação
    sql(f"insert into service_order_items (workshop_id, order_id, kind, description, quantity, unit_price) values ('{ws}', '{o}', 'part', 'Correa', 1, 80000)")
    pg.goto(BASE+f"/oficina/os/{o}",wait_until="networkidle")
    record(A,"Total mudou: aviso para reenviar", pg.locator("[data-testid=quote-changed]").count()==1, "")
    pg.click("[data-testid=quote-whatsapp]"); pg.wait_for_timeout(3000)
    record(A,"Reenvio volta para 'aguardando' com o mesmo link", sql(f"select quote_status||'|'||quote_token from service_orders where id='{o}'")==f"pending|{tok}", "")
    q.goto(link,wait_until="networkidle"); record(A,"Cliente vê o total novo para aprovar", "330.000" in body(q) and q.locator("[data-testid=public-approve]").count()==1, "")
    # pronto para retirar
    sql(f"update service_orders set status='ready' where id='{o}'")
    pg.goto(BASE+f"/oficina/os/{o}",wait_until="networkidle"); pg.click("[data-testid=ready-whatsapp]"); pg.wait_for_timeout(3000)
    txt=urllib.parse.unquote(waurls[-1].split("text=",1)[-1])
    record(A,"Avisar que está listo", "listo para retirar" in txt and "330.000" in txt, txt[:100])
    # próxima revisão
    pg.goto(BASE+f"/oficina/os/{o}",wait_until="networkidle")
    pg.fill("input[name=next_service_date]", sql("select to_char(current_date + 10,'YYYY-MM-DD')"))
    pg.fill("input[name=next_service_km]", "60000")
    pg.locator("[data-testid=next-service]").locator("xpath=ancestor::form").locator("button[type=submit]").last.click(); pg.wait_for_timeout(2500)
    record(A,"Próxima revisão salva", sql(f"select next_service_date = current_date + 10 and next_service_km=60000 from service_orders where id='{o}'")=="t", "")
    pg.goto(BASE+"/oficina",wait_until="networkidle")
    record(A,"Aparece em 'Próximas revisiones'", pg.locator("[data-testid=return-row]").count()==1 and "Maria Gomez" in pg.locator("[data-testid=returns]").inner_text(), pg.locator("[data-testid=returns]").inner_text()[:150])
    pg.screenshot(path="/tmp/audit/shots/p23-retornos.png", full_page=True)
    pg.click("[data-testid=return-whatsapp]"); pg.wait_for_timeout(3000)
    txt=urllib.parse.unquote(waurls[-1].split("text=",1)[-1])
    record(A,"Lembrete de revisão no WhatsApp", waurls[-1].startswith("https://wa.me/595982086171") and "revisión" in txt and "60.000 km" in txt, txt[:120])
    record(A,"Fica marcado como avisado", sql(f"select next_service_notified_at is not null from service_orders where id='{o}'")=="t", "")
    # veículo voltou (OS nova): some da lista
    sql(f"insert into service_orders (workshop_id, client_id, vehicle_id, number, created_by) values ('{ws}', '{cl}', '{v}', 0, '{dono}')")
    pg.goto(BASE+"/oficina",wait_until="networkidle")
    record(A,"Veículo voltou: sai da lista", pg.locator("[data-testid=return-row]").count()==0, "")
    c2.close(); c.close(); b.close()
summary()
