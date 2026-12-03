# Link do vendedor/dono em espanhol e português: botão ES/PT no topo, lembrado no celular.
import subprocess, hashlib, datetime
from playwright.sync_api import sync_playwright
BASE="http://localhost:3100"
def sql(q):
    r=subprocess.run(["psql","-h","/tmp","-p","5499","-U","postgres","-X","-q","-t","-A","-d","e2e","-c",q],capture_output=True,text=True)
    if r.returncode: print("SQL ERR",r.stderr)
    return r.stdout.strip()
res=[]
def record(n,ok,info=""):
    res.append(ok); print(("PASS " if ok else "FAIL ")+n+("" if ok else f"  [{str(info)[:400]}]"))
T=(datetime.datetime.now(datetime.timezone.utc)-datetime.timedelta(hours=3)).date().isoformat()
sql("truncate sales_reps cascade")
raw="p44-token-"+"y"*30; h=hashlib.sha256(raw.encode()).hexdigest()
r1=sql(f"insert into sales_reps(name, token_hash, token_expires_at) values ('João Silva','{h}', now()+interval '30 days') returning id").splitlines()[0]
v1=sql(f"insert into sales_visits(rep_id,business_name,contact_name,scheduled_at) values ('{r1}','Padaria Sol','Ana','{T} 23:30-03') returning id").splitlines()[0]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/opt/pw-browsers/chromium-1243/chrome-linux64/chrome",args=["--no-sandbox"])
    ctx=b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,is_mobile=True); pg=ctx.new_page()
    pg.goto(f"{BASE}/v/{raw}",wait_until="networkidle")
    record("Abre em espanhol por padrão", "Hola, João" in pg.locator("h1").inner_text() and pg.locator("[data-testid=rep-tab-hoy]").inner_text().startswith("Hoy"))
    pg.locator("[data-testid=rep-lang-pt]").click(); pg.wait_for_timeout(2500)
    record("Troca para português", "Olá, João" in pg.locator("h1").inner_text() and pg.locator("[data-testid=rep-tab-hoy]").inner_text().startswith("Hoje") and "Nova visita" in pg.locator("[data-testid=rep-new-visit]").inner_text())
    pg.screenshot(path="/tmp/p44-pt.png")
    pg.goto(f"{BASE}/v/{raw}/{v1}",wait_until="networkidle")
    txt=pg.content()
    record("Visita em português (Como foi?, Reagendar, Histórico)", "Como foi?" in txt and "Reagendar" in txt and "Histórico com este cliente" in txt and "Mostrou interesse?" in txt)
    pg.locator("[data-testid=report-submit]").click(); pg.wait_for_timeout(2000)
    record("Erro do servidor aparece em português", "Escreva um resumo de como foi a conversa." in pg.locator("[data-testid=report-form]").inner_text(), pg.locator("[data-testid=report-form]").inner_text())
    pg.locator("[data-testid=result-notes]").fill("Gostou, vai pensar."); pg.locator("[data-testid=report-submit]").click(); pg.wait_for_timeout(3000)
    record("Salvo em português", "Salvo." in pg.locator("[data-testid=report-form]").inner_text() and sql(f"select status from sales_visits where id='{v1}'")=="done")
    pg.goto(f"{BASE}/v/{raw}/nueva",wait_until="networkidle")
    record("Nova visita em português", "Nova visita" in pg.locator("h1").inner_text() and pg.locator("text=Endereço").count()>=1)
    # lembrado em outra aba
    p2=ctx.new_page(); p2.goto(f"{BASE}/v/{raw}",wait_until="networkidle")
    record("Idioma fica lembrado", "Olá" in p2.locator("h1").inner_text())
    p2.locator("[data-testid=rep-lang-es]").click(); p2.wait_for_timeout(2500)
    record("Volta para espanhol", "Hola" in p2.locator("h1").inner_text())
    b.close()
print(f"{sum(res)}/{len(res)}")
