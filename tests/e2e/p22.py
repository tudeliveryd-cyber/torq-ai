import subprocess
from playwright.sync_api import sync_playwright
from lib import sql, record, new_user, grant_plan, BASE, summary
from ui_lib import launch, ctx, login, mock_mode
A="Ruído (desligado)"
subprocess.run(["bash","/home/claude/torq-ai/tests/e2e/reset.sh"],capture_output=True); mock_mode("ok")
adm=new_user("adm@p22.test","Adm"); sql(f"insert into admins(user_id) values ('{adm}')")
m=new_user("mec@p22.test","Mecanico"); grant_plan(m,"carros")
with sync_playwright() as p:
    b=launch(p); c=ctx(b,390,844,mobile=True); pg=c.new_page()
    login(pg,"mec@p22.test",wait="**/painel*")
    pg.goto(BASE+"/assistente",wait_until="networkidle")
    record(A,"Botão Gravar ruído não aparece", pg.locator("[data-testid=noise-button]").count()==0, "")
    r=pg.request.post(BASE+"/api/noise", multipart={"durationMs":"5000"})
    record(A,"Rota de ruído desligada (404)", r.status==404, str(r.status))
    c.close(); b.close()
summary()
