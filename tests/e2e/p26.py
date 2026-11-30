import subprocess
from playwright.sync_api import sync_playwright
from lib import sql, record, new_user, grant_plan, BASE, summary
from ui_lib import launch, ctx, body, login
A="Painel da oficina"
subprocess.run(["bash","/home/claude/torq-ai/tests/e2e/reset.sh"],capture_output=True)
adm=new_user("adm@p26.test","Adm"); sql(f"insert into admins(user_id) values ('{adm}')")
dono=new_user("dono@p26.test","Dono","workshop","light"); grant_plan(dono,"moto_carro")
staff=new_user("staff@p26.test","Staff")
mec=new_user("mec@p26.test","Mec"); grant_plan(mec,"motos")
ws=sql(f"insert into workshops (name, owner_id) values ('Taller Uno', '{dono}') returning id").splitlines()[0]
sql(f"insert into workshop_members (workshop_id, user_id, role) values ('{ws}', '{staff}', 'staff')")
cl=sql(f"insert into clients (workshop_id, name, phone) values ('{ws}', 'Ana Paz', '0981 000 111') returning id").splitlines()[0]
v=sql(f"insert into shop_vehicles (workshop_id, client_id, make, model) values ('{ws}', '{cl}', 'Honda', 'CG') returning id").splitlines()[0]
def os_(st): return sql(f"insert into service_orders (workshop_id, client_id, vehicle_id, number, created_by, status) values ('{ws}', '{cl}', '{v}', 0, '{dono}', '{st}') returning id").splitlines()[0]
o1=os_("open"); o2=os_("ready"); o3=os_("waiting_parts"); o4=os_("open")
sql(f"insert into service_order_items (workshop_id, order_id, kind, description, quantity, unit_price) values ('{ws}', '{o4}', 'labor', 'X', 1, 100000)")
sql(f"update service_orders set status='delivered' where id='{o4}'")
sql(f"select set_config('torq.quote_rpc','1',false); update service_orders set quote_token=gen_random_uuid(), quote_status='approved' where id='{o1}'")
sql(f"insert into appointments (workshop_id, title, starts_at, ends_at, client_id) values ('{ws}', 'Rev', now()+interval '10 minutes', now()+interval '40 minutes', '{cl}')")
with sync_playwright() as p:
    b=launch(p)
    c=ctx(b,390,844,locale="es-PY",mobile=True); pg=c.new_page(); login(pg,"dono@p26.test",wait=None); pg.wait_for_timeout(3000)
    pg.goto(BASE+"/painel",wait_until="networkidle")
    k=lambda i: pg.locator(f"[data-testid=kpi-{i}]").inner_text()
    record(A,"KPIs: 3 OS em curso, 1 turno hoje, por cobrar 100.000", "3" in k("open") and "1" in k("today") and "100.000" in k("receivable"), f"{k('open')}|{k('today')}|{k('receivable')}")
    kinds=[pg.locator("[data-testid=attention-row]").nth(i).get_attribute("data-kind") for i in range(pg.locator("[data-testid=attention-row]").count())]
    record(A,"Requiere atención: aprovado, pronta e repuestos (nessa ordem)", kinds==["approved","ready","waiting"], str(kinds))
    record(A,"Data e nome da oficina no topo", "Taller Uno" in pg.locator("[data-testid=painel-date]").inner_text(), "")
    pg.screenshot(path="/tmp/audit/shots/p26.png", full_page=True)
    c.close()
    c=ctx(b,390,844,locale="es-PY",mobile=True); pg=c.new_page(); login(pg,"staff@p26.test",wait=None); pg.wait_for_timeout(3000)
    pg.goto(BASE+"/painel",wait_until="networkidle")
    record(A,"Funcionário: sem Por cobrar, vê Listas para entregar", pg.locator("[data-testid=kpi-receivable]").count()==0 and "1" in pg.locator("[data-testid=kpi-ready]").inner_text(), "")
    c.close()
    c=ctx(b,390,844,locale="es-PY",mobile=True); pg=c.new_page(); login(pg,"mec@p26.test",wait=None); pg.wait_for_timeout(3000)
    pg.goto(BASE+"/painel",wait_until="networkidle")
    record(A,"Mecânico sem oficina: sem painel da oficina", pg.locator("[data-testid=workshop-overview]").count()==0 and "Algo deu errado" not in body(pg), "")
    c.close(); b.close()
summary()
