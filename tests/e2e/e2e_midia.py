"""
Testes de ponta a ponta da Etapa 4: fotos, ditado por voz, relatório PDF,
arquivos privados, exclusão e limpeza. Usa o simulador do Supabase (com as regras
reais de RLS do Storage no PostgreSQL) e o simulador da OpenAI.

A imagem usada aqui é SINTÉTICA (tests/e2e/fixtures) e serve apenas para testar
o envio e o armazenamento. Ela não representa um caso real de diagnóstico.
"""
import json, os, re, subprocess, time, urllib.request
from playwright.sync_api import sync_playwright

BASE = "http://localhost:3100"

# O site abre em espanhol sem escolha salva: os contextos de teste em pt-BR gravam a escolha "pt" (como quem tocou em PT).
from playwright.sync_api import Browser as _Browser
_orig_new_context = _Browser.new_context
def _new_context(self, *a, **kw):
    c = _orig_new_context(self, *a, **kw)
    loc = (kw.get("locale") or "pt-BR")[:2]
    c.add_cookies([{"name": "torq_locale", "value": "es" if loc == "es" else "pt", "url": BASE}])
    return c
_Browser.new_context = _new_context

SHOTS = os.environ.get("SHOTS", "/tmp/torq-e2e-shots")
FIXTURE = os.path.join(os.path.dirname(__file__), "fixtures", "imagem-sintetica-teste.jpg")
STORAGE = "/tmp/torq-storage/attachments"
CRON_SECRET = os.environ.get("CRON_SECRET", "test-cron-secret")
results = []
os.makedirs(SHOTS, exist_ok=True)


def wait_js(page, expr, timeout=30000):
    """Espera uma condição na página sem eval (compatível com a CSP do site)."""
    end = time.time() + timeout / 1000
    while time.time() < end:
        try:
            if page.evaluate(expr):
                return True
        except Exception:
            pass
        time.sleep(0.2)
    raise TimeoutError(f"condição não atendida: {expr[:80]}")

def check(name, cond, extra=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + (f"  [{extra}]" if extra and not cond else ""))


def sql(q):
    out = subprocess.run(["psql", "-h", "/tmp", "-p", "5499", "-U", "postgres", "-d", "e2e", "-tAc", q], capture_output=True, text=True)
    return out.stdout.strip()


def mock_mode(m):
    urllib.request.urlopen(urllib.request.Request("http://localhost:54400/__mode", data=m.encode(), method="POST")).read()


def requests_log():
    try:
        return [json.loads(l) for l in open("/tmp/openai-requests.jsonl")]
    except FileNotFoundError:
        return []


def signup(page, name, email, pwd):
    page.goto(BASE + "/cadastro")
    page.fill("input[name=fullName]", name)
    page.fill("input[name=email]", email)
    page.fill("input[name=password]", pwd)
    page.click("button[type=submit]:not([aria-label])")
    page.wait_for_url("**/conta/assinatura")


with sync_playwright() as p:
    b = p.chromium.launch(
        executable_path="/usr/bin/google-chrome",
        args=["--no-sandbox", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
    )
    ctx = b.new_context(viewport={"width": 1366, "height": 860}, locale="pt-BR", permissions=["microphone"], accept_downloads=True)
    pg = ctx.new_page()
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))

    signup(pg, "Carlos Mídia", "carlos@midia.com", "midia12345")
    uid = sql("select id from auth.users where email='carlos@midia.com'")
    # Plano de teste sem fotos/áudio (todos os planos à venda incluem esses recursos)
    sql("insert into plans (id,name,price_monthly_usd,price_yearly_usd,monthly_queries,max_vehicles,allow_media,allow_reports,allow_workshop,max_team_members,active,sort_order,description) values ('teste','TORQ TESTE',1,10,10,1,false,false,false,1,false,9,'teste') on conflict (id) do update set monthly_queries=10, max_vehicles=1, allow_media=false, allow_reports=false")
    sql(f"update profiles set plan_id='teste' where id='{uid}'")

    # 1. Plano sem mídia: recursos bloqueados
    pg.goto(BASE + "/assistente", wait_until="networkidle")
    pg.click("button[aria-label='Anexar fotos']")
    check("plano sem mídia: anexar foto mostra aviso de plano", pg.locator("text=assim que o seu plano for ativado").count() > 0)
    resp = pg.request.post(BASE + "/api/transcribe", multipart={"audio": {"name": "a.webm", "mimeType": "audio/webm", "buffer": b"\x1a\x45\xdf\xa3" + b"0" * 100}, "durationMs": "1000"})
    check("plano sem mídia: API de transcrição recusa (403)", resp.status == 403, resp.status)

    # Cliente passa para o plano TORQ START (alteração feita pelo administrador)
    sql(f"update profiles set plan_id='plus' where id='{uid}'")

    # 2. Cadastra veículo para o relatório
    pg.goto(BASE + "/garagem/novo")
    pg.fill("input[name=make]", "Toyota"); pg.fill("input[name=model]", "Corolla"); pg.fill("input[name=year]", "2019")
    pg.fill("input[name=engine]", "2.0 Dynamic Force"); pg.select_option("select[name=fuel]", "flex"); pg.fill("input[name=mileage]", "61000")
    pg.click("button[type=submit]:not([aria-label])")
    pg.wait_for_url(re.compile(r".*/garagem/[0-9a-f-]{36}$"))
    vid = pg.url.rsplit("/", 1)[1]

    # 3. Foto: compressão, envio privado, sem GPS
    pg.goto(f"{BASE}/assistente?veiculo={vid}", wait_until="networkidle")
    pg.set_input_files("input[data-testid=photo-input]", FIXTURE)
    wait_js(pg, "document.querySelectorAll('button[aria-label=Remover]').length === 1", timeout=20000)
    att = sql(f"select id||'|'||storage_path||'|'||uploaded||'|'||width||'x'||height from attachments where user_id='{uid}' and kind='image'")
    check("foto registrada e enviada ao armazenamento privado", att.endswith("|true|2048x1365"), att)
    path = att.split("|")[1]
    stored = open(os.path.join(STORAGE, path), "rb").read()
    check("foto armazenada sem metadados EXIF/GPS", b"Exif" not in stored[:4096] and b"TesteFabricante" not in stored, len(stored))
    check("foto guardada na pasta do próprio usuário", path.startswith(uid + "/"))
    check("prazo de guarda de 12 meses", sql(f"select (expires_at = created_at + interval '12 months') from attachments where storage_path='{path}'") == "t")

    # 4. Envio só com foto (sem texto)
    pg.click("button[aria-label=Enviar]")
    pg.wait_for_url(re.compile(r".*/assistente/[0-9a-f-]{36}$"), timeout=20000)
    cid = pg.url.rsplit("/", 1)[1]
    pg.wait_for_selector(".prose-torq")
    reqs = [r for r in requests_log() if r.get("stream")]
    last_user = [m for m in reqs[-1]["input"] if m.get("role") == "user"][-1]
    imgs = [c for c in last_user["content"] if c.get("type") == "input_image"] if isinstance(last_user["content"], list) else []
    check("imagem enviada à IA pelo servidor (data URL JPEG)", len(imgs) == 1 and imgs[0]["image_url"].startswith("data:image/jpeg;base64,"))
    check("instruções incluem a análise de fotos", "Análise de fotos" in reqs[-1]["instructions"])
    check("mensagem só com foto recebe texto padrão", sql(f"select content from messages where conversation_id='{cid}' and role='user'") == "Analise as fotos enviadas.")
    check("foto vinculada à mensagem e à conversa", sql(f"select count(*) from attachments where conversation_id='{cid}' and message_id is not null") == "1")
    pg.reload(wait_until="networkidle")
    pg.wait_for_selector(f"img[alt='Foto enviada ao assistente']")
    src = pg.get_attribute("img[alt='Foto enviada ao assistente']", "src")
    check("foto exibida por link assinado temporário", "/storage/v1/object/sign/" in src and "token=" in src, src)
    pg.click("img[alt='Foto enviada ao assistente']")
    check("foto abre em tela cheia", pg.locator("[role=dialog] img").count() == 1)
    pg.screenshot(path=f"{SHOTS}/foto-tela-cheia.png")
    pg.click("button[aria-label='Fechar foto']")

    # 5. Ditado por voz (microfone simulado do Chrome)
    pg.click("button[aria-label='Ditar por voz']")
    pg.wait_for_selector("text=Gravando")
    pg.screenshot(path=f"{SHOTS}/gravando.png")
    pg.wait_for_timeout(1800)
    pg.click("button[aria-label='Concluir gravação']")
    wait_js(pg, "document.querySelector('textarea') && document.querySelector('textarea').value.includes('transcrição do ditado')", timeout=20000)
    check("ditado transcrito para o campo de mensagem", "o motor falha ao acelerar" in pg.input_value("textarea"))
    tlog = [r for r in requests_log() if r.get("endpoint") == "transcriptions"][-1]
    check("transcrição usa o modelo gpt-transcribe", tlog["fields"].get("model") == "gpt-transcribe", tlog["fields"])
    check("transcrição recebe vocabulário automotivo e idiomas PT/ES", any(k.startswith("keywords") for k in tlog["fields"]) and any(k.startswith("languages") for k in tlog["fields"]), list(tlog["fields"].keys()))
    check("gravação guardada como anexo privado", sql(f"select count(*) from attachments where user_id='{uid}' and kind='audio' and uploaded and transcript like '%%transcrição%%'") == "1")
    check("transcrição não consome consulta", sql(f"select count(*) from usage_events where user_id='{uid}' and kind='assistant_reply'") == "1")
    pg.screenshot(path=f"{SHOTS}/ditado.png")
    pg.click("button[aria-label=Enviar]")
    wait_js(pg, "document.querySelectorAll('.prose-torq').length >= 2", timeout=20000)
    pg.wait_for_timeout(800)
    check("gravação vinculada à mensagem", sql(f"select count(*) from attachments where kind='audio' and conversation_id='{cid}' and message_id is not null") == "1")
    check("mensagem ditada marcada na conversa", pg.locator("text=Ditado por voz").count() >= 1)

    # 6. Relatório PDF
    wait_js(pg, "document.body.innerText.includes('Coletando informações') || document.body.innerText.includes('Hipóteses em análise')", timeout=20000)
    pg.click("button:has-text('Diagnóstico')")
    pg.wait_for_selector("text=Gerar relatório PDF")
    pg.screenshot(path=f"{SHOTS}/painel-relatorio.png")
    with pg.expect_download(timeout=30000) as dl:
        pg.click("text=Gerar relatório PDF")
    pdf_path = f"{SHOTS}/relatorio.pdf"
    dl.value.save_as(pdf_path)
    head = open(pdf_path, "rb").read(5)
    txt = subprocess.run(["pdftotext", pdf_path, "-"], capture_output=True, text=True).stdout
    check("relatório baixado é um PDF", head == b"%PDF-")
    check("PDF tem título e logotipo textual TORQ AI", "Relatório técnico de diagnóstico" in txt and "TORQ" in txt)
    check("PDF traz dados do veículo", "Toyota Corolla" in txt and "2.0 Dynamic Force" in txt and "61.000 km" in txt, txt[:300])
    check("PDF traz a seção de possíveis causas", "POSSÍVEIS CAUSAS" in txt.upper())
    check("PDF traz observações gerais de segurança", "cavaletes" in txt)
    check("PDF numera as páginas", re.search(r"Página 1 de \d", txt) is not None)
    check("relatório registrado no banco", sql(f"select count(*) from reports where conversation_id='{cid}' and vehicle_id='{vid}'") == "1")
    subprocess.run(["pdftoppm", "-r", "60", "-png", "-f", "1", "-l", "1", pdf_path, f"{SHOTS}/relatorio"], check=False)
    pg.keyboard.press("Escape")
    pg.goto(f"{BASE}/garagem/{vid}")
    check("relatório listado na página do veículo", pg.locator("text=TQ-").count() >= 1)

    # 7. Falha da IA com foto: a foto volta para o campo, nada é vinculado
    pg.goto(f"{BASE}/assistente/{cid}", wait_until="networkidle")
    pg.set_input_files("input[data-testid=photo-input]", FIXTURE)
    wait_js(pg, "document.querySelectorAll('button[aria-label=Remover]').length === 1", timeout=20000)
    mock_mode("fail")
    pg.fill("textarea", "Segunda foto")
    pg.click("button[aria-label=Enviar]")
    pg.wait_for_selector("[data-alert=error]", timeout=15000)
    check("falha da IA devolve a foto ao campo", pg.locator("button[aria-label=Remover]").count() == 1)
    check("foto não fica vinculada após a falha", sql(f"select count(*) from attachments where user_id='{uid}' and kind='image' and message_id is null") == "1")
    mock_mode("ok")
    pg.click("button[aria-label=Remover]")
    pg.wait_for_timeout(1200)
    check("remover foto do campo apaga o arquivo", sql(f"select count(*) from attachments where user_id='{uid}' and kind='image' and message_id is null") == "0")

    # 8. Falha na transcrição: nada é guardado
    before = sql(f"select count(*) from attachments where user_id='{uid}' and kind='audio'")
    mock_mode("quota")
    pg.click("button[aria-label='Ditar por voz']")
    pg.wait_for_timeout(1200)
    pg.click("button[aria-label='Concluir gravação']")
    pg.wait_for_selector("[data-alert=error]", timeout=15000)
    check("falha na transcrição mostra erro", "indisponível" in pg.inner_text("[data-alert=error]"))
    check("falha na transcrição não guarda gravação", sql(f"select count(*) from attachments where user_id='{uid}' and kind='audio'") == before)
    mock_mode("nospeech")
    pg.click("button[aria-label='Ditar por voz']")
    pg.wait_for_timeout(1200)
    pg.click("button[aria-label='Concluir gravação']")
    pg.wait_for_selector("[data-alert=error]:has-text('entender')", timeout=15000)
    check("fala não reconhecida mostra orientação", True)
    mock_mode("ok")

    # 9. Isolamento entre usuários
    ctx2 = b.new_context(locale="pt-BR")
    p2 = ctx2.new_page()
    signup(p2, "Outra Pessoa", "outra@midia.com", "outra12345")
    uid2 = sql("select id from auth.users where email='outra@midia.com'")
    sql(f"update profiles set plan_id='plus' where id='{uid2}'")
    foreign = sql(f"select id from attachments where user_id='{uid}' and kind='image' limit 1")
    r = p2.request.post(BASE + "/api/assistant", data={"message": "teste", "attachmentIds": [foreign]})
    check("outro usuário não usa foto alheia (400)", r.status == 400, r.status)
    r = p2.request.get(f"{BASE}/api/reports/{cid}")
    check("outro usuário não gera relatório alheio (404)", r.status == 404, r.status)
    stolen = p2.request.get(f"http://localhost:54321/storage/v1/object/attachments/{path}")
    check("outro usuário não baixa o arquivo direto do Storage", stolen.status >= 400, stolen.status)
    p2.goto(BASE + "/conta/arquivos")
    check("lista de arquivos do outro usuário vazia", p2.locator("text=Nenhuma foto ou gravação guardada").count() == 1)

    # 10. Fotos e gravações: listar e excluir
    pg.goto(BASE + "/conta")
    pg.click("text=Fotos e gravações")
    pg.wait_for_url("**/conta/arquivos")
    check("página lista foto e gravação", pg.locator("img[alt=Foto]").count() == 1 and pg.locator("audio").count() == 1)
    pg.screenshot(path=f"{SHOTS}/arquivos.png", full_page=True)
    pg.locator("li:has(img[alt=Foto]) button:has-text('Excluir')").click()
    wait_js(pg, "document.querySelectorAll('img[alt=Foto]').length === 0", timeout=10000)
    check("foto excluída do banco", sql(f"select count(*) from attachments where user_id='{uid}' and kind='image'") == "0")
    check("foto excluída do armazenamento", not os.path.exists(os.path.join(STORAGE, path)))
    pg.goto(f"{BASE}/assistente/{cid}", wait_until="networkidle")
    check("conversa continua após excluir a foto", pg.locator(".prose-torq").count() >= 2)

    # 11. Exclusão da conversa remove os arquivos
    audio_path = sql(f"select storage_path from attachments where user_id='{uid}' and kind='audio'")
    pg.click("button[aria-label=Excluir]")
    pg.click("text=Confirmar exclusão")
    pg.wait_for_url(f"{BASE}/assistente")
    check("excluir conversa apaga a gravação do armazenamento", audio_path and not os.path.exists(os.path.join(STORAGE, audio_path)) and sql(f"select count(*) from attachments where user_id='{uid}'") == "0")

    # 12. Limpeza diária (prazo de 12 meses)
    pg.goto(f"{BASE}/assistente", wait_until="networkidle")
    pg.set_input_files("input[data-testid=photo-input]", FIXTURE)
    wait_js(pg, "document.querySelectorAll('button[aria-label=Remover]').length === 1", timeout=20000)
    old_path = sql(f"select storage_path from attachments where user_id='{uid}' and kind='image'")
    sql(f"update attachments set expires_at = now() - interval '1 day' where storage_path='{old_path}'")
    r = pg.request.get(BASE + "/api/cron/limpeza")
    check("limpeza recusa chamada sem a chave (401)", r.status == 401, r.status)
    r = pg.request.get(BASE + "/api/cron/limpeza", headers={"Authorization": f"Bearer {CRON_SECRET}"})
    check("limpeza remove arquivos vencidos", r.ok and r.json().get("removed") == 1 and not os.path.exists(os.path.join(STORAGE, old_path)), r.text())

    check("nenhum erro de JavaScript nas páginas", not errors, errors[:3])
    b.close()

passed = sum(1 for _, ok in results if ok)
print(f"\n{passed}/{len(results)} testes passaram")
