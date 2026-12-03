# Proposta em espanhol e português (botão ES/PT no link, no PDF e nas respostas), prévia do WhatsApp da Araújo Tech
# (não do TORQ) e logo do cliente no link e no PDF.
# Servidor: SUPABASE_SECRET_KEY=test-service-key e OPENAI_BASE_URL=http://localhost:54400/v1 (openai-mock.mjs rodando).
import subprocess, os, io, re, json
from playwright.sync_api import sync_playwright
from pypdf import PdfReader
BASE="http://localhost:3100"
LOGO=os.path.join(os.path.dirname(__file__),"fixtures","logo-cliente.png")
def sql(q):
    r=subprocess.run(["psql","-h","/tmp","-p","5499","-U","postgres","-X","-q","-t","-A","-d","e2e","-c",q],capture_output=True,text=True)
    if r.returncode: print("SQL ERR",r.stderr)
    return r.stdout.strip()
res=[]
def record(n,ok,info=""):
    res.append(bool(ok)); print(("PASS " if ok else "FAIL ")+n+("" if ok else f"  [{str(info)[:3000]}]"))
def pdf(b):
    rd=PdfReader(io.BytesIO(b)); return "\n".join(p.extract_text() or "" for p in rd.pages), sum(len(p.images) for p in rd.pages)
INTERNAL=["Custo","custo","Margem","margem","Gs. 60.000","cost_hour","margin_pct"]

sql("truncate auth.users cascade"); sql("truncate sales_clients cascade"); sql("truncate sales_reps cascade"); sql("delete from sales_custom_requests")
sql("delete from storage.objects where bucket_id='sales-custom'")
adm=sql("insert into auth.users (email, raw_user_meta_data, encrypted_password) values ('dono@p46.test', '{\"full_name\":\"Dono\"}', 'senhaforte123') returning id").splitlines()[0]
sql(f"insert into admins(user_id) values ('{adm}')")
items=json.dumps([{"title":"Configurador visual","description":"Gorra en 3D con colores","amount":4000000,"hours":40},{"title":"Inventario","description":"Control de materiales","amount":2000000,"hours":20}]).replace("'","''")
rid=sql(f"""insert into sales_custom_requests(business_name, contact_name, contact_phone, description, author_name, status, project_name, intro, tech_spec, technologies, modules, quote_items, extras, quote_amount, quote_days, payment_terms, includes, excludes, cost_hour, margin_pct, currency, valid_days)
 values ('Gorras Kepi','Ana Kepi','0981123456','Plataforma de gorras personalizadas con configurador.','Dono','review','Plataforma TU KEPI','Presentación del proyecto para Gorras Kepi.','• Sistema web responsivo\n• Panel de administración','Next.js, PostgreSQL',
 '[{{"name":"Configurador","description":"Diseño de gorras","features":["Colores","Logo bordado"]}}]','{items}','[]',6000000,30,'50% al aprobar y 50% en la entrega.','• Desarrollo\n• Capacitación','• Hosting',60000,40,'PYG',15) returning id""").splitlines()[0]

with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/opt/pw-browsers/chromium-1243/chrome-linux64/chrome",args=["--no-sandbox"])
    ctx=b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,is_mobile=True); pg=ctx.new_page()
    pg.goto(BASE+"/entrar",wait_until="networkidle"); pg.wait_for_timeout(2500); pg.fill("input[name=email]","dono@p46.test"); pg.fill("input[name=password]","senhaforte123"); pg.click("button[type=submit]:not([aria-label])"); pg.wait_for_timeout(3000)
    pg.goto(f"{BASE}/comercial/personalizados/{rid}",wait_until="networkidle")
    # Logo
    record("Campo de logo do cliente na proposta", pg.locator("[data-testid=custom-logo]").count()==1 and pg.locator("[data-testid=custom-logo-img]").count()==0)
    pg.locator("[data-testid=custom-logo-input]").set_input_files(LOGO); pg.wait_for_timeout(4000); pg.reload(wait_until="networkidle")
    lp=sql(f"select name from storage.objects where bucket_id='sales-custom' and name like '{rid}/logo-%' order by name desc limit 1")
    record("Logo enviado (PNG) e aparece", re.search(r"/logo-\d+\.png$", lp or "") and pg.locator("[data-testid=custom-logo-img]").count()==1, lp)
    pg.locator("[data-testid=custom-logo-remove]").click(); pg.wait_for_timeout(3000); pg.reload(wait_until="networkidle")
    record("Tirar o logo", pg.locator("[data-testid=custom-logo-img]").count()==0)
    pg.locator("[data-testid=custom-logo-input]").set_input_files(LOGO); pg.wait_for_timeout(4000); pg.reload(wait_until="networkidle")
    record("Enviar de novo", pg.locator("[data-testid=custom-logo-img]").count()==1)
    r=pg.request.get(f"{BASE}/comercial/personalizados/{rid}/pdf"); t,imgs=pdf(r.body())
    record("PDF de prévia já sai com o logo do cliente", imgs>=2 and "BORRADOR" in t, [imgs, t[:200]])
    r=pg.request.get(f"{BASE}/comercial/personalizados/{rid}/pdf?lang=pt"); t,_=pdf(r.body())
    record("PDF de prévia em português", "RASCUNHO" in t and "Investimento" in t and "Proposta comercial" in t, t[:300])
    # Envio com tradução
    import time; t0=time.time()
    pg.locator("[data-testid=custom-share]").click(); pg.locator("[data-testid=custom-share-link]").wait_for(timeout=15000)
    record("Envio sai na hora (não espera a tradução)", time.time()-t0 < 8, time.time()-t0)
    for _ in range(40):
        if sql(f"select count(*) from storage.objects where bucket_id='sales-custom' and name='{rid}/i18n-v1.json'")=="1": break
        pg.wait_for_timeout(1000)
    pg.wait_for_timeout(500); tr=json.loads(open(f"/tmp/torq-storage/sales-custom/{rid}/i18n-v1.json").read()) if os.path.exists(f"/tmp/torq-storage/sales-custom/{rid}/i18n-v1.json") else {}
    link=pg.locator("[data-testid=custom-share-link]").inner_text().strip(); tok=link.split("/propuesta/")[1]
    snap=json.loads(sql(f"select snapshot from sales_proposal_versions where request_id='{rid}' and version=1"))
    record("Depois do envio, a tradução ES/PT fica pronta e a versão guarda o logo", tr.get("pt",{}).get("project_name")=="[PT] Plataforma TU KEPI" and tr["es"]["project_name"]=="Plataforma TU KEPI" and (snap.get("client_logo") or "").startswith(rid+"/logo-"), [json.dumps(tr)[:300], snap.get("client_logo")])
    record("Tradução não leva valores nem custos", tr and not any(x in json.dumps(tr) for x in ["4000000","60000","cost","margin","hours"]))
    pg.reload(wait_until="networkidle")
    record("Equipe vê que a versão em português está pronta", pg.locator("[data-testid=proposal-translation]").get_attribute("data-status")=="ready")
    sql(f"delete from storage.objects where bucket_id='sales-custom' and name like '{rid}/i18n-v1%'")
    pg.reload(wait_until="networkidle")
    record("Sem tradução: aparece o aviso e o botão Traduzir de novo", pg.locator("[data-testid=proposal-translation]").get_attribute("data-status")=="none" and pg.locator("[data-testid=proposal-translate-retry]").count()==1)
    pg.locator("[data-testid=proposal-translate-retry]").click()
    for _ in range(40):
        if sql(f"select count(*) from storage.objects where bucket_id='sales-custom' and name='{rid}/i18n-v1.json'")=="1": break
        pg.wait_for_timeout(1000)
    pg.wait_for_timeout(500); pg.reload(wait_until="networkidle")
    record("Traduzir de novo funciona", pg.locator("[data-testid=proposal-translation]").get_attribute("data-status")=="ready")
    pg.locator("[data-testid=custom-share]").scroll_into_view_if_needed()
    pg.locator("[data-testid=custom-share]").click(); pg.locator("[data-testid=custom-share-link]").wait_for(timeout=15000)
    link=pg.locator("[data-testid=custom-share-link]").inner_text().strip(); tok=link.split("/propuesta/")[1]
    for _ in range(40):
        if sql(f"select count(*) from storage.objects where bucket_id='sales-custom' and name='{rid}/i18n-v2.json'")=="1": break
        pg.wait_for_timeout(1000)
    pg.locator("[data-testid=custom-share-lang-pt]").click()
    record("Vendedor escolhe mandar em português: link com ?lang=pt", pg.locator("[data-testid=custom-share-link]").inner_text().strip().endswith("?lang=pt"))
    wa=pg.locator("a",has_text="Enviar por WhatsApp").get_attribute("href")
    record("Mensagem do WhatsApp em português", "Ol%C3%A1" in wa or "Olá" in wa, wa[:200])
    # Cliente
    c=b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,is_mobile=True).new_page()
    c.goto(link,wait_until="networkidle"); body=c.locator("body").text_content()
    record("Link abre em espanhol por padrão", "Propuesta comercial" in body and "Inversión total" in body and "Plataforma TU KEPI" in body and "[PT]" not in body, body[:300])
    record("Logo do cliente aparece no link", c.locator("[data-testid=proposal-client-logo] img").count()==1)
    html=c.content()
    og=dict(re.findall(r'<meta property="(og:[a-z_:]+)" content="([^"]*)"',html))
    record("Prévia do WhatsApp com Araújo Tech, não TORQ", "Araújo Tech" in og.get("og:title","") and og.get("og:site_name")=="Araújo Tech Sistemas" and "/propuesta/" in og.get("og:image","") and "/og?lang=es" in og.get("og:image","") and og.get("og:title","").startswith("Presupuesto") and "TORQ" not in json.dumps(og), og)
    img=c.request.get(og.get("og:image","").replace("https://torqaiassist.com",BASE).replace("http://localhost:3100",BASE))
    record("Imagem da prévia carrega", img.status==200 and img.headers.get("content-type","").startswith("image/"), [img.status, og.get("og:image")])
    c.locator("[data-testid=proposal-lang-pt]").click(); c.wait_for_timeout(2500); body=c.locator("body").text_content()
    record("Botão PT: textos e conteúdo em português", "Proposta comercial" in body and "Investimento total" in body and "[PT] Plataforma TU KEPI" in body and "[PT] Configurador visual" in body and "Condições de pagamento" in body and "inversión" not in c.locator("main").inner_text().lower(), [k for k in ["Proposta comercial","Investimento total","[PT] Plataforma TU KEPI","[PT] Configurador visual","Condições de pagamento"] if k not in body]+(["Inversión"] if "inversión" in c.locator("main").inner_text().lower() else []))
    record("Valores não mudam com o idioma", "6.000.000" in body)
    c.reload(wait_until="networkidle")
    record("Idioma fica lembrado", "Investimento total" in c.locator("body").text_content())
    pdfa=c.locator("[data-testid=proposal-pdf]").get_attribute("href")
    r=c.request.get(BASE+pdfa); t,imgs=pdf(r.body())
    record("PDF do cliente em português com logo", pdfa.endswith("lang=pt") and "[PT] Plataforma TU KEPI" in t and "Investimento" in t and "Aprovação do cliente" in t and imgs>=2 and not any(x in t for x in INTERNAL), [pdfa, imgs, t[:300]])
    r=c.request.get(f"{BASE}/propuesta/{tok}/pdf?lang=es"); t,_=pdf(r.body())
    record("PDF do cliente em espanhol", "Plataforma TU KEPI" in t and "[PT]" not in t and "Inversión" in t, t[:200])
    c.locator("[data-testid=proposal-lang-es]").click(); c.wait_for_timeout(2500)
    record("Volta para espanhol", "Inversión total" in c.locator("body").text_content())
    # ?lang=pt no link
    d=b.new_context(viewport={"width":390,"height":844}).new_page(); d.goto(link+"?lang=pt",wait_until="networkidle"); body=d.locator("body").text_content()
    og=dict(re.findall(r'<meta property="(og:[a-z_:]+)" content="([^"]*)"',d.content()))
    record("Link com ?lang=pt abre em português (e a prévia também)", "Investimento total" in body and og.get("og:title","").startswith("Orçamento") and "lang=pt" in og.get("og:image",""), [body[:200], og.get("og:title")])
    # Aprovação em português
    d.locator("[data-testid=proposal-approve-open]").click(); body=d.locator("body").text_content()
    record("Formulário de aprovação em português", "Nome completo" in body and "Confirmar aprovação" in body and "Li a proposta" in body, body[-600:])
    d.locator("[data-testid=proposal-name]").fill("Ana Kepi"); d.locator("[data-testid=proposal-doc]").fill("4.555.666"); d.locator("[data-testid=proposal-accept]").check()
    d.locator("[data-testid=proposal-approve]").click(); d.wait_for_timeout(3500); body=d.locator("body").text_content()
    record("Aprovada: mensagem em português e registro salvo", "Proposta aprovada" in body and sql(f"select decision||'|'||decided_name from sales_proposal_versions where request_id='{rid}'")=="approved|Ana Kepi", body[-400:])
    # Link antigo sem tradução continua funcionando
    sql(f"update sales_custom_requests set status='review' where id='{rid}'")
    b.close()
print(f"\n{sum(res)}/{len(res)} passaram")
