# Painel Araújo Tech: pedidos de sistema personalizado (migração 35): descrição + fotos, pelo Painel, pela Minha agenda e pelo link do vendedor.
# O servidor precisa rodar com SUPABASE_SECRET_KEY=test-service-key (o vendedor envia pelo servidor).
import subprocess, datetime, hashlib, os
from playwright.sync_api import sync_playwright
BASE="http://localhost:3100"
IMG=os.path.join(os.path.dirname(__file__),"fixtures","imagem-sintetica-teste.jpg")
def sql(q):
    r=subprocess.run(["psql","-h","/tmp","-p","5499","-U","postgres","-X","-q","-t","-A","-d","e2e","-c",q],capture_output=True,text=True)
    if r.returncode: print("SQL ERR",r.stderr)
    return r.stdout.strip()
res=[]
def record(n,ok,info=""):
    res.append(ok); print(("PASS " if ok else "FAIL ")+n+("" if ok else f"  [{str(info)[:400]}]"))
today=(datetime.datetime.now(datetime.timezone.utc)-datetime.timedelta(hours=3)).date(); T=today.isoformat()
sql("truncate auth.users cascade"); sql("truncate sales_clients cascade"); sql("truncate sales_reps cascade"); sql("delete from sales_products"); sql("delete from storage.objects where bucket_id='sales-custom'")
def user(email,name):
    return sql(f"insert into auth.users (email, raw_user_meta_data, encrypted_password) values ('{email}', '{{\"full_name\":\"{name}\"}}', 'senhaforte123') returning id").splitlines()[0]
adm=user("dono@p41.test","Dono"); sql(f"insert into admins(user_id) values ('{adm}')")
socio=user("socio@p41.test","Socio"); sql(f"insert into sales_staff(user_id, name) values ('{socio}','Socio')")
raw="p41-token-"+"x"*30; h=hashlib.sha256(raw.encode()).hexdigest()
r1=sql(f"insert into sales_reps(name, token_hash, token_expires_at) values ('Marcos','{h}', now()+interval '30 days') returning id").splitlines()[0]
v1=sql(f"insert into sales_visits(rep_id,business_name,contact_name,scheduled_at) values ('{r1}','Panaderia Sol','Ana','{T} 14:00-03') returning id").splitlines()[0]
t1=sql(f"insert into sales_owner_tasks(user_id,title,starts_at,contact_name) values ('{adm}','Reunião com a Ferretería','{T} 10:00-03','Carlos Ferretería') returning id").splitlines()[0]
def login(pg,e):
    pg.goto(BASE+"/entrar",wait_until="networkidle"); pg.wait_for_timeout(2500); pg.fill("input[name=email]",e); pg.fill("input[name=password]","senhaforte123"); pg.click("button[type=submit]:not([aria-label])"); pg.wait_for_timeout(3000)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/opt/pw-browsers/chromium-1243/chrome-linux64/chrome",args=["--no-sandbox"])
    pg=b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,is_mobile=True).new_page()
    login(pg,"dono@p41.test"); pg.goto(BASE+"/comercial/personalizados",wait_until="networkidle")
    record("Aba Personalizados no menu", pg.locator("nav[aria-label=Comercial] a",has_text="Personalizados").count()==1)
    pg.locator("[data-testid=custom-new] summary").click()
    f=pg.locator("[data-testid=custom-new]")
    f.locator("[data-testid=custom-business]").fill("Taller Rápido"); f.locator("[data-testid=custom-description]").fill("Quiere un sistema de turnos con recordatorio por WhatsApp y control de stock de repuestos.")
    f.locator("[data-testid=custom-photo-input]").set_input_files(IMG)
    record("Mostra a prévia da foto antes de salvar", f.locator("img").count()==1)
    f.locator("[data-testid=custom-save]").click(); pg.wait_for_timeout(5000)
    rid=sql("select id from sales_custom_requests where business_name='Taller Rápido'")
    record("Pedido salvo com autor", sql(f"select author_name from sales_custom_requests where id='{rid}'")=="Dono", rid)
    record("Foto enviada e guardada", sql(f"select count(*) from sales_custom_request_photos where request_id='{rid}'")=="1" and sql(f"select count(*) from storage.objects where bucket_id='sales-custom' and name like '{rid}/%'")=="1")
    pg.goto(BASE+"/comercial/personalizados",wait_until="networkidle")
    card=pg.locator("[data-testid=custom-card]",has_text="Taller Rápido")
    record("Cartão com a descrição e a foto", "turnos con recordatorio" in card.inner_text() and card.locator("[data-testid=custom-photos] img").count()==1)
    ok_img=pg.evaluate("() => [...document.querySelectorAll('[data-testid=custom-photos] img')].every(i => i.complete && i.naturalWidth > 0)")
    record("A foto abre (link assinado)", ok_img)
    pg.screenshot(path="/tmp/p41-personalizados.png",full_page=True)
    card.locator("[data-testid=custom-quote-open]").click(); card.locator("[data-testid=custom-status]").select_option("quoted"); card.locator("[data-testid=custom-amount]").fill("3.500.000"); card.locator("[data-testid=custom-quote-save]").click(); pg.wait_for_timeout(3000)
    record("Situação e valor do orçamento", sql(f"select status||'|'||quote_amount from sales_custom_requests where id='{rid}'")=="quoted|3500000")
    pg.goto(BASE+"/comercial/personalizados",wait_until="networkidle")
    card=pg.locator("[data-testid=custom-card]",has_text="Taller Rápido")
    with pg.expect_file_chooser() as fc: card.locator("[data-testid=custom-more-photos]").click()
    fc.value.set_files(IMG); pg.wait_for_timeout(4000)
    record("Adicionar mais fotos depois", sql(f"select count(*) from sales_custom_request_photos where request_id='{rid}'")=="2")
    # Pela Minha agenda
    pg.goto(BASE+"/minha-agenda",wait_until="networkidle")
    t=pg.locator("[data-testid=owner-list] [data-testid=owner-task]",has_text="Ferretería")
    t.locator("[data-testid=owner-custom]").click()
    record("Formulário já vem com o cliente do compromisso", t.locator("[data-testid=custom-business]").input_value()=="Carlos Ferretería")
    t.locator("[data-testid=custom-description]").fill("Sistema de presupuestos para la ferretería, con lista de precios."); t.locator("[data-testid=custom-save]").click(); pg.wait_for_timeout(3500)
    record("Pedido pela Minha agenda ligado ao compromisso", sql(f"select count(*) from sales_custom_requests where task_id='{t1}'")=="1")
    pg.goto(BASE+"/minha-agenda",wait_until="networkidle")
    record("Compromisso mostra 1 personalizado", "1 personalizado" in pg.locator("[data-testid=owner-list]").inner_text())
    # Vendedor pelo link
    pv=b.new_context(viewport={"width":390,"height":844},is_mobile=True).new_page()
    pv.goto(f"{BASE}/v/{raw}/{v1}",wait_until="networkidle")
    pv.locator("[data-testid=rep-custom] summary").click()
    rf=pv.locator("[data-testid=rep-custom]")
    record("Vendedor: formulário em espanhol com o cliente da visita", "sistema a medida" in rf.inner_text() and rf.locator("[data-testid=custom-business]").input_value()=="Panaderia Sol")
    rf.locator("[data-testid=custom-description]").fill("Quiere controlar pedidos de la panadería e imprimir tickets."); rf.locator("[data-testid=custom-photo-input]").set_input_files(IMG)
    rf.locator("[data-testid=custom-save]").click(); pv.wait_for_timeout(5000)
    rr=sql(f"select id from sales_custom_requests where visit_id='{v1}'")
    record("Vendedor: pedido salvo com vendedor, visita e foto", sql(f"select rep_id||'|'||author_name from sales_custom_requests where id='{rr}'")==f"{r1}|Marcos" and sql(f"select count(*) from sales_custom_request_photos where request_id='{rr}'")=="1", rr)
    pv.goto(f"{BASE}/v/{raw}/{v1}",wait_until="networkidle")
    record("Vendedor vê o pedido enviado", "1 enviado" in pv.locator("[data-testid=rep-custom]").inner_text())
    pv.screenshot(path="/tmp/p41-vendedor.png",full_page=True)
    pv.goto(f"{BASE}/v/token-errado/{v1}",wait_until="networkidle")
    record("Link inválido não mostra o formulário", pv.locator("[data-testid=rep-custom]").count()==0)
    # Equipe vê tudo
    pg.goto(BASE+"/comercial/personalizados",wait_until="networkidle")
    txt=pg.locator("[data-testid=custom-list]").inner_text()
    record("Lista com os 3 pedidos (Painel, agenda e vendedor)", "Taller Rápido" in txt and "Ferretería" in txt and "Panaderia Sol" in txt and "Marcos" in txt and "ver visita" in txt, txt)
    card=pg.locator("[data-testid=custom-card]",has_text="Panaderia Sol")
    card.locator("[data-testid=custom-quote-open]").click(); card.locator("[data-testid=custom-delete]").click(); pg.wait_for_timeout(2500)
    record("Excluir sem apagar", sql(f"select deleted_at is not null from sales_custom_requests where id='{rr}'")=="t")
    ps=b.new_context(viewport={"width":390,"height":844},is_mobile=True).new_page()
    login(ps,"socio@p41.test"); ps.goto(BASE+"/comercial/personalizados",wait_until="networkidle")
    record("Sócio também vê os pedidos", "Taller Rápido" in ps.locator("[data-testid=custom-list]").inner_text())
    b.close()
print(f"{sum(res)}/{len(res)}")
