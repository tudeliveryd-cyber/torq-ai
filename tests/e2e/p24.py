import subprocess, os
from PIL import Image
from playwright.sync_api import sync_playwright
from lib import sql, record, new_user, grant_plan, BASE, summary
from ui_lib import launch, ctx, body, login
A="Logo grande"
subprocess.run(["bash","/home/claude/torq-ai/tests/e2e/reset.sh"],capture_output=True)
adm=new_user("adm@p24.test","Adm"); sql(f"insert into admins(user_id) values ('{adm}')")
dono=new_user("dono@p24.test","Dono","workshop","light"); grant_plan(dono,"carros")
ws=sql(f"insert into workshops (name, owner_id) values ('Araújo', '{dono}') returning id").splitlines()[0]
# foto grande (~3-4 MB)
import random
im=Image.effect_noise((3000,2400),80).convert("RGB"); im.save("/tmp/foto-grande.jpg",quality=95)
print("tamanho", os.path.getsize("/tmp/foto-grande.jpg"))
im2=Image.new("RGBA",(1200,1200),(0,0,0,0)); 
from PIL import ImageDraw; d=ImageDraw.Draw(im2); d.ellipse((100,100,1100,1100),fill=(140,20,200,255)); im2.save("/tmp/logo-transp.png")
with sync_playwright() as p:
    b=launch(p); c=ctx(b,390,844,locale="es-PY",mobile=True); pg=c.new_page()
    login(pg,"dono@p24.test",wait=None); pg.wait_for_timeout(3000)
    pg.goto(BASE+"/oficina/configuracoes",wait_until="networkidle")
    pg.set_input_files("[data-testid=logo-file]","/tmp/foto-grande.jpg"); pg.wait_for_timeout(2500)
    pg.locator("[data-testid=workshop-logo] button[type=submit]").click(); pg.wait_for_timeout(3000)
    t=body(pg); n=sql(f"select length(data) from workshop_logos where workshop_id='{ws}'")
    record(A,"Foto de vários MB: reduzida e salva, sem erro", "Algo deu errado" not in t and n.isdigit() and int(n)<=400000, f"len={n}")
    sql(f"delete from workshop_logos where workshop_id='{ws}'")  # o simulador local não faz upsert
    pg.goto(BASE+"/oficina/configuracoes",wait_until="networkidle")
    pg.set_input_files("[data-testid=logo-file]","/tmp/logo-transp.png"); pg.wait_for_timeout(2000)
    btn=pg.locator("[data-testid=workshop-logo] button[type=submit]"); print("enabled", btn.is_enabled(), pg.locator("input[name=logo_data]").input_value()[:40])
    msgs=[]; pg.on("console", lambda m: msgs.append(m.text))
    btn.click(); pg.wait_for_timeout(4000); pg.locator("[data-testid=workshop-logo]").screenshot(path="/tmp/audit/shots/p24b.png"); print(msgs[:5]); print(pg.locator("[data-testid=workshop-logo]").inner_text()[-200:])
    print(body(pg)[body(pg).find("Logo"):][:300]); pref=sql(f"select left(data,22) from workshop_logos where workshop_id='{ws}'")
    record(A,"PNG com transparência continua PNG", pref=="data:image/png;base64,", pref)
    pg.screenshot(path="/tmp/audit/shots/p24.png",full_page=True)
    c.close(); b.close()
summary()
