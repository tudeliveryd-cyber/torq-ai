import subprocess
from playwright.sync_api import sync_playwright
from lib import sql, record, new_user, BASE, summary
from ui_lib import launch, ctx, body, login, mock_mode
A="Conta de demonstração"
subprocess.run(["bash","/home/claude/torq-ai/tests/e2e/reset.sh"],capture_output=True); mock_mode("ok")
adm=new_user("adm@p31.test","Jean Carlos"); sql(f"insert into admins(user_id) values ('{adm}')")
SH={}
with sync_playwright() as p:
    b=launch(p); c=ctx(b,390,844,mobile=True); pg=c.new_page()
    login(pg,"adm@p31.test",wait=None); pg.wait_for_timeout(2500)
    pg.goto(BASE+"/admin/demonstracao",wait_until="networkidle")
    record(A,"Página pede para criar", pg.locator("[data-testid=demo-create]").count()==1, "")
    pg.fill("[data-testid=demo-password]","demo2026"); pg.locator("[data-testid=demo-create] button[type=submit]").click(); pg.wait_for_timeout(8000)
    pg.reload(wait_until="networkidle")
    uid=sql("select id from auth.users where email='demo.torq@usuarios.torqaiassist.com'").strip()
    cnt=sql(f"select (select count(*) from service_orders o join workshops w on w.id=o.workshop_id where w.owner_id='{uid}')||'|'||(select count(*) from clients c join workshops w on w.id=c.workshop_id where w.owner_id='{uid}')||'|'||(select count(*) from conversations where user_id='{uid}')||'|'||(select count(*) from appointments a join workshops w on w.id=a.workshop_id where w.owner_id='{uid}')||'|'||(select plan_id from profiles where id='{uid}')||'|'||(select count(*) from workshop_logos l join workshops w on w.id=l.workshop_id where w.owner_id='{uid}')").strip()
    record(A,"Cria conta com oficina, 5 ordens, 5 clientes, 5 consultas, agenda, logo e plano completo", cnt=="5|5|5|3|business_total|1", cnt)
    record(A,"Página mostra a conta pronta", pg.locator("[data-testid=demo-ready]").count()==1 and pg.locator("[data-testid=demo-username]").inner_text()=="demo.torq", body(pg)[:200])
    st=sql(f"select string_agg(o.status::text||':'||o.total::bigint,',' order by o.number) from service_orders o join workshops w on w.id=o.workshop_id where w.owner_id='{uid}'").strip()
    record(A,"Ordens em situações diferentes com valores", st=="in_progress:760000,waiting_parts:275000,ready:1350000,delivered:960000,open:0", st)
    record(A,"Clientes de exemplo sem telefone", sql(f"select count(*) from clients c join workshops w on w.id=c.workshop_id where w.owner_id='{uid}' and coalesce(c.phone,'')<>''").strip()=="0", "")
    # entra como demo e vê o painel
    c2=ctx(b,390,844,locale="es-PY",mobile=True); q=c2.new_page(); login(q,"demo.torq","demo2026",wait=None); q.wait_for_timeout(3000)
    q.goto(BASE+"/painel",wait_until="networkidle"); q.wait_for_timeout(800)
    t=q.inner_text("body").replace("\u00a0"," ")
    record(A,"Painel da demonstração cheio", "Su taller hoy" in t and "Gs. 750.000" in t, t[:300])
    SH["painel"]="/tmp/p31-painel.png"; q.screenshot(path=SH["painel"])
    q.goto(BASE+"/oficina/os",wait_until="networkidle"); SH["os"]="/tmp/p31-os.png"; q.screenshot(path=SH["os"])
    # mexe durante a demo
    ws=sql(f"select id from workshops where owner_id='{uid}'").strip()
    sql(f"insert into clients (workshop_id,name) values ('{ws}','Cliente da demo ao vivo')")
    c2.close()
    pg.locator("button:has-text('Restaurar dados')").click(); pg.wait_for_timeout(8000)
    cnt2=sql(f"select (select count(*) from clients where workshop_id='{ws}')||'|'||(select count(*) from service_orders where workshop_id='{ws}')||'|'||(select count(*) from conversations where user_id='{uid}')||'|'||(select count(*) from workshops where owner_id='{uid}')").strip()
    record(A,"Restaurar volta ao exemplo (sem o que foi criado na demo)", cnt2=="5|5|5|1" and sql(f"select count(*) from clients where name='Cliente da demo ao vivo'").strip()=="0", cnt2)
    c3=ctx(b,390,844,locale="es-PY",mobile=True); r=c3.new_page(); login(r,"demo.torq","demo2026",wait=None); r.wait_for_timeout(2500)
    record(A,"Depois de restaurar, a senha continua", "/painel" in r.url, r.url)
    pg.goto(BASE+"/admin/demonstracao",wait_until="networkidle"); SH["admin"]="/tmp/p31-admin.png"; pg.screenshot(path=SH["admin"],full_page=True)
    b.close()
import json; json.dump(SH,open("/tmp/p31-shots.json","w"))
summary()
