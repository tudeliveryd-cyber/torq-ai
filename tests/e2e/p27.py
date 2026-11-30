import subprocess
from playwright.sync_api import sync_playwright
from lib import sql, record, new_user, grant_plan, BASE, summary
from ui_lib import launch, ctx, login
A="Menu da oficina"
subprocess.run(["bash","/home/claude/torq-ai/tests/e2e/reset.sh"],capture_output=True)
adm=new_user("adm@p27.test","Adm"); sql(f"insert into admins(user_id) values ('{adm}')")
dono=new_user("dono@p27.test","Dono","workshop","light"); grant_plan(dono,"moto_carro")
staff=new_user("staff@p27.test","Staff")
ws=sql(f"insert into workshops (name, owner_id) values ('Taller Uno', '{dono}') returning id").splitlines()[0]
sql(f"insert into workshop_members (workshop_id, user_id, role) values ('{ws}', '{staff}', 'staff')")
with sync_playwright() as p:
    b=launch(p)
    for loc in ["es","pt"]:
        c=ctx(b,375,740,locale="es-PY" if loc=="es" else "pt-BR",mobile=True); c.add_cookies([{"name":"torq_locale","value":loc,"url":BASE}]); pg=c.new_page(); login(pg,"dono@p27.test",wait=None); pg.wait_for_timeout(3000)
        pg.goto(BASE+"/oficina",wait_until="networkidle")
        tiles=pg.locator("[data-testid=workshop-nav] ul.grid a")
        boxes=[tiles.nth(i).bounding_box() for i in range(tiles.count())]
        record(A,f"[{loc}] Celular: 6 botões, todos dentro da tela (sem rolar para o lado)", len(boxes)==6 and all(bx["x"]>=0 and bx["x"]+bx["width"]<=375 for bx in boxes) and pg.evaluate("document.documentElement.scrollWidth")<=375, str([round(bx['x']+bx['width']) for bx in boxes]))
        record(A,f"[{loc}] Celular: 3 por linha, botões altos (≥ 44 px)", len({round(bx['y']) for bx in boxes})==2 and min(bx["height"] for bx in boxes)>=44, "")
        tiles.nth(5).click(); pg.wait_for_url("**/oficina/configuracoes"); pg.wait_for_timeout(500)
        record(A,f"[{loc}] Tocar em Configuração abre e fica destacado", pg.locator("[data-testid=workshop-nav] ul.grid [aria-current=page]").get_attribute("href").endswith("/oficina/configuracoes"), "")
        c.close()
    c=ctx(b,375,740,locale="es-PY",mobile=True); pg=c.new_page(); login(pg,"staff@p27.test",wait=None); pg.wait_for_timeout(3000); pg.goto(BASE+"/oficina",wait_until="networkidle")
    record(A,"Funcionário: 5 botões (sem Informes)", pg.locator("[data-testid=workshop-nav] ul.grid a").count()==5, "")
    c.close()
    c=ctx(b,1366,900,locale="es-PY",mobile=False); pg=c.new_page(); login(pg,"dono@p27.test",wait=None); pg.wait_for_timeout(3000); pg.goto(BASE+"/oficina/os",wait_until="networkidle")
    record(A,"Computador: abas com ícone, grade escondida", pg.locator("[data-testid=workshop-nav] ul.grid").is_hidden() and pg.locator("[data-testid=workshop-nav] ul.hidden a").count()==6 and pg.locator("[data-testid=workshop-nav] ul.hidden [aria-current=page]").get_attribute("href").endswith("/oficina/os"), "")
    pg.screenshot(path="/tmp/audit/shots/p27-desk.png")
    c.close(); b.close()
summary()
