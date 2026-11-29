import json, re, subprocess, time, urllib.request
from playwright.sync_api import sync_playwright, expect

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

SHOTS = "/home/claude/shots3"
results = []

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

def openai_requests():
    try:
        return [json.loads(l) for l in open("/tmp/openai-requests.jsonl")]
    except FileNotFoundError:
        return []

subprocess.run(["mkdir", "-p", SHOTS])

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    ctx = b.new_context(viewport={"width": 1366, "height": 860}, locale="pt-BR")
    pg = ctx.new_page()
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))

    # 1. Visitante: assistente pede login; descrição da home é guardada
    pg.goto(BASE + "/", wait_until="networkidle")
    pg.fill("textarea", "Luz da injeção acesa e falha em marcha lenta")
    pg.fill("input[placeholder^='Ex.: Toyota']", "Gol 1.6 2018")
    pg.click("text=Iniciar diagnóstico")
    pg.wait_for_url("**/entrar?next=*")
    check("visitante é levado ao login ao abrir o assistente", "/entrar" in pg.url)

    # 2. Cadastro
    pg.click("text=Criar conta")
    pg.wait_for_url("**/cadastro")
    pg.screenshot(path=f"{SHOTS}/cadastro.png", full_page=True)
    pg.click("button[type=submit]:not([aria-label])")  # vazio
    pg.wait_for_selector("[data-alert=error]", timeout=10000)
    check("cadastro vazio mostra erro", pg.locator("[data-alert=error]").is_visible())
    pg.fill("input[name=fullName]", "Jean Teste")
    pg.fill("input[name=email]", "jean@teste.com")
    pg.fill("input[name=password]", "123")
    pg.click("button[type=submit]:not([aria-label])")
    pg.wait_for_selector("[data-alert=error]:has-text('8 caracteres')", timeout=10000)
    check("senha curta é recusada", "8 caracteres" in pg.inner_text("[data-alert=error]"))
    pg.fill("input[name=fullName]", "Jean Teste")
    pg.fill("input[name=email]", "jean@teste.com")
    pg.fill("input[name=password]", "senhaforte123")
    pg.click("button[type=submit]:not([aria-label])")
    pg.wait_for_url("**/conta/assinatura")
    check("cadastro cria conta e abre a escolha de plano", "/conta/assinatura" in pg.url)
    check("perfil criado no banco: mecânico, sem plano", sql("select full_name||'|'||account_type||'|'||plan_id from profiles") == "Jean Teste|mechanic|free")
    check("assinatura não oferece plano grátis", "Grátis" not in pg.content() and "TORQ MOTOS" in pg.content() and "Nenhum plano ativo" in pg.content())
    pg.goto(BASE + "/painel")
    check("painel avisa conta aguardando ativação", "Conta aguardando ativação" in pg.content())
    pg.goto(BASE + "/assistente")
    check("assistente bloqueado sem plano", "ainda não tem um plano ativo" in pg.content() and pg.locator("textarea").count() == 0)
    # Plano de teste (10 consultas, 1 veículo, sem fotos) para os testes seguintes
    sql("insert into plans (id,name,price_monthly_usd,price_yearly_usd,monthly_queries,max_vehicles,allow_media,allow_reports,allow_workshop,max_team_members,active,sort_order,description) values ('teste','TORQ TESTE',1,10,10,1,false,false,false,1,false,9,'teste') on conflict (id) do update set monthly_queries=10, max_vehicles=1, allow_media=false")
    sql("update profiles set plan_id='teste'")
    pg.goto(BASE + "/painel")
    check("painel saúda pelo nome", "Olá, Jean" in pg.inner_text("h1"))
    check("painel mostra 0 de 10 consultas", "0 de 10" in pg.inner_text("main") if pg.locator("main").count() else "0 de 10" in pg.content())
    pg.screenshot(path=f"{SHOTS}/painel-vazio.png", full_page=True)

    # 3. Usuário logado não vê /entrar
    pg.goto(BASE + "/entrar")
    check("usuário logado é redirecionado do login para o painel", "/painel" in pg.url)

    # 4. Garagem: validação, cadastro, limite, edição
    pg.goto(BASE + "/garagem")
    check("garagem vazia", "Nenhum veículo cadastrado" in pg.content())
    pg.goto(BASE + "/garagem/novo")
    pg.click("button[type=submit]:not([aria-label])")
    pg.wait_for_timeout(800)
    check("veículo sem dados mostra erros de campo", pg.locator("[aria-invalid=true]").count() >= 4, pg.locator("[aria-invalid=true]").count())
    pg.fill("input[name=make]", "Volkswagen")
    pg.fill("input[name=model]", "Gol")
    pg.fill("input[name=year]", "2018")
    pg.fill("input[name=engine]", "1.6 MSI")
    pg.select_option("select[name=fuel]", "flex")
    pg.fill("input[name=mileage]", "84.300")
    pg.fill("input[name=plate]", "abc1d23")
    pg.click("button[type=submit]:not([aria-label])")
    pg.wait_for_url(re.compile(r".*/garagem/[0-9a-f-]{36}$"))
    vid = pg.url.rsplit("/", 1)[1]
    check("veículo salvo no banco", sql("select make||' '||model||' '||year||' '||mileage||' '||plate from vehicles") == "Volkswagen Gol 2018 84300 ABC1D23")
    check("tipo padrão do veículo é carro", sql("select category from vehicles") == "car")
    pg.screenshot(path=f"{SHOTS}/veiculo.png", full_page=True)

    pg.goto(BASE + "/garagem/novo")
    pg.fill("input[name=make]", "Fiat"); pg.fill("input[name=model]", "Uno"); pg.fill("input[name=year]", "2012")
    pg.select_option("select[name=fuel]", "flex"); pg.fill("input[name=mileage]", "1000")
    pg.click("button[type=submit]:not([aria-label])")
    pg.wait_for_selector("[data-alert=error]")
    check("plano com limite bloqueia 2º veículo", "até 1 veículo" in pg.inner_text("[data-alert=error]"), pg.inner_text("[data-alert=error]"))
    check("banco continua com 1 veículo", sql("select count(*) from vehicles") == "1")

    pg.goto(f"{BASE}/garagem/{vid}/editar")
    check("formulário tem os 8 tipos de veículo", pg.locator("select[name=category] option").count() == 8)
    pg.select_option("select[name=category]", "agricultural")
    check("máquina agrícola troca quilometragem por horímetro", "Horímetro" in pg.inner_text("body"))
    check("tipos fora do plano marcados no formulário", "Caminhão · fora do seu plano" in pg.inner_text("select[name=category]"))
    pg.select_option("select[name=category]", "truck")
    pg.fill("input[name=mileage]", "85000")
    pg.click("button[type=submit]:not([aria-label])")
    pg.wait_for_selector("[data-alert=error]")
    check("plano leve não cadastra caminhão", "não está incluído no seu plano" in pg.inner_text("[data-alert=error]") and sql("select category from vehicles") == "car")
    sql("update plans set allow_heavy = true where id = 'teste'")
    pg.select_option("select[name=category]", "truck")
    pg.fill("input[name=mileage]", "85000")
    pg.click("button[type=submit]:not([aria-label])")
    pg.wait_for_url(f"**/garagem/{vid}")
    check("edição de quilometragem salva", sql("select mileage from vehicles") == "85000")
    check("tipo do veículo alterado para caminhão", sql("select category from vehicles") == "truck" and "Caminhão" in pg.inner_text("body"))

    # 5. Assistente: nova consulta com veículo e streaming
    pg.goto(f"{BASE}/garagem/{vid}")
    pg.click("text=Nova consulta com este veículo")
    pg.wait_for_url("**/assistente?veiculo=*")
    try:
        wait_js(pg, "document.querySelector('textarea') && document.querySelector('textarea').value.length > 0", timeout=10000)
    except Exception:
        pass
    check("descrição da página inicial recuperada", "Luz da injeção" in pg.input_value("textarea"))
    check("veículo pré-selecionado", pg.input_value("#vehicle-select") == vid)
    pg.screenshot(path=f"{SHOTS}/assistente-novo.png")
    pg.click("button[aria-label=Enviar]")
    pg.wait_for_url(re.compile(r".*/assistente/[0-9a-f-]{36}$"), timeout=20000)
    pg.wait_for_selector(".prose-torq")
    pg.wait_for_timeout(1000)
    cid = pg.url.rsplit("/", 1)[1]
    check("resposta transmitida e exibida", "RESPOSTA DE TESTE" in pg.inner_text(".prose-torq"))
    check("mensagens salvas (usuário + assistente)", sql(f"select string_agg(role::text, ',' order by created_at) from messages where conversation_id='{cid}'") == "user,assistant")
    check("uso registrado (1 consulta)", sql("select count(*) from usage_events where kind='assistant_reply'") == "1")
    check("conversa vinculada ao veículo", sql(f"select vehicle_id from conversations where id='{cid}'") == vid)
    reqs = [r for r in openai_requests() if r.get("stream")]
    sysmsg = reqs[-1]["instructions"]
    check("instruções do especialista incluem o veículo", "Volkswagen" in sysmsg and "85.000 km" in sysmsg, sysmsg[:200])
    check("instruções indicam caminhão e priorizam pesados", "caminhão · Volkswagen" in sysmsg and 'seção "Veículos pesados" com prioridade' in sysmsg and "J1939" in sysmsg)
    check("modelo configurado enviado", reqs[-1]["model"] == "gpt-6.2-sol")
    check("chave da API enviada pelo servidor", reqs[-1]["auth"].startswith("Bearer sk-test"))
    key = reqs[-1]["auth"].split(" ", 1)[1]
    leak = subprocess.run(["grep", "-rl", key, "/home/claude/torq-ai/.next/static"], capture_output=True, text=True).stdout.strip()
    html = pg.content()
    check("chave da API ausente dos arquivos do navegador", not leak and key not in html, leak)
    check("conversa não fica armazenada na OpenAI (store=false)", reqs[-1]["store"] is False)
    check("identificador anônimo, sem o ID do usuário", len(reqs[-1]["safety_identifier"]) == 32 and "-" not in reqs[-1]["safety_identifier"])
    # Diagnóstico gerado automaticamente ao abrir a conversa
    wait_js(pg, "document.body.innerText.includes('Coletando informações')", timeout=15000)
    check("diagnóstico gerado e salvo", sql(f"select diagnosis->>'status' from conversations where id='{cid}'") == "collecting_info")
    dreq = [r for r in openai_requests() if r.get("text", {}).get("format", {}).get("type") == "json_schema"]
    check("diagnóstico usa saída estruturada estrita", dreq and dreq[-1]["text"]["format"]["strict"] is True)
    pg.screenshot(path=f"{SHOTS}/assistente-conversa.png")

    # 6. Segunda mensagem: histórico enviado
    pg.fill("textarea", "O código é P0301")
    pg.keyboard.press("Enter")
    wait_js(pg, "document.querySelectorAll('.prose-torq').length >= 2")
    pg.wait_for_timeout(1500)
    reqs = [r for r in openai_requests() if r.get("stream")]
    roles = [m["role"] for m in reqs[-1]["input"]]
    check("histórico da conversa enviado à IA", roles == ["user", "assistant", "developer", "user"], roles)
    check("referência SAE do código enviada ao modelo", "Falha de combustão detectada no cilindro 1" in reqs[-1]["input"][2]["content"])
    check("uso = 2 (diagnóstico não consome consulta)", sql("select count(*) from usage_events where kind='assistant_reply'") == "2")
    check("código OBD2 registrado na mensagem", sql(f"select obd_codes[1] from messages where conversation_id='{cid}' and role='user' order by created_at desc limit 1") == "P0301")
    jtxt = "\n".join(m["content"] for m in reqs[-1]["input"] if m["role"] == "developer" and isinstance(m["content"], str))
    check("sem SPN na mensagem, nenhuma nota J1939", "J1939" not in jtxt)
    wait_js(pg, "document.body.innerText.includes('Hipóteses em análise')", timeout=15000)
    check("diagnóstico atualizado após nova mensagem", sql(f"select diagnosis->>'status' from conversations where id='{cid}'") == "hypotheses")
    pg.click("button:has-text('Diagnóstico')")
    pg.wait_for_selector("[role=dialog]")
    dlg = pg.inner_text("[role=dialog]")
    check("painel mostra definição SAE do código", "definição sae" in dlg.lower() and "cilindro 1" in dlg)
    check("painel mostra causas e testes", "[TESTE] Causa 1" in dlg and "como confirmar" in dlg.lower(), dlg[dlg.find("POSS"):][:900] if "POSS" in dlg else dlg[-900:])
    check("veículo da garagem tem prioridade no painel", "Volkswagen Gol 1.6 MSI 2018" in dlg and "Salvar veículo" not in dlg)
    pg.screenshot(path=f"{SHOTS}/diagnostico.png")
    pg.keyboard.press("Escape")

    # 7. Persistência após recarregar
    pg.reload(wait_until="networkidle")
    check("histórico persiste após recarregar", pg.locator(".prose-torq").count() == 2)
    check("conversa aparece na lista lateral", pg.locator(f"aside a[href='/assistente/{cid}']").count() == 1)

    # 8. Renomear
    pg.click("button[aria-label=Renomear]")
    pg.fill("header input, div.min-h-14 input", "Falha cilindro 1")
    pg.click("button[aria-label=Salvar]")
    pg.wait_for_timeout(1200)
    check("conversa renomeada", sql(f"select title from conversations where id='{cid}'") == "Falha cilindro 1")

    # 9. Falha da IA: nada fica gravado
    mock_mode("fail")
    pg.goto(BASE + "/assistente", wait_until="networkidle")
    pg.fill("textarea", "Teste de falha")
    pg.click("button[aria-label=Enviar]")
    pg.wait_for_selector("[data-alert=error]", timeout=15000)
    check("falha da IA mostra erro", "não respondeu" in pg.inner_text("[data-alert=error]"))
    check("texto devolvido ao campo", pg.input_value("textarea") == "Teste de falha")
    check("falha não deixa conversa órfã", sql("select count(*) from conversations") == "1")
    check("falha não consome consulta", sql("select count(*) from usage_events where kind='assistant_reply'") == "2")
    mock_mode("quota")
    pg.goto(BASE + "/assistente", wait_until="networkidle")
    pg.fill("textarea", "Teste sem créditos")
    pg.click("button[aria-label=Enviar]")
    pg.wait_for_selector("[data-alert=error]", timeout=15000)
    check("conta sem créditos mostra 'indisponível', sem resposta inventada", "indisponível" in pg.inner_text("[data-alert=error]") and pg.locator(".prose-torq").count() == 0)
    check("nenhuma conversa gravada sem créditos", sql("select count(*) from conversations") == "1")
    mock_mode("ok")

    # 10. Limite do plano
    sql("insert into usage_events (user_id, kind) select id, 'assistant_reply' from auth.users, generate_series(1,8)")
    pg.goto(BASE + "/assistente", wait_until="networkidle")
    pg.fill("textarea", "Mais uma")
    pg.click("button[aria-label=Enviar]")
    pg.wait_for_selector("[data-alert=error]")
    check("limite do plano bloqueia consulta", "limite de consultas" in pg.inner_text("[data-alert=error]"))
    pg.goto(BASE + "/painel")
    check("painel mostra 10 de 10", "10 de 10" in pg.content())

    # 11. Conta: idioma
    pg.goto(BASE + "/conta")
    pg.select_option("select[name=locale]", "es")
    pg.click("button[type=submit]:not([aria-label])")
    pg.wait_for_selector("[data-alert=success]")
    pg.goto(BASE + "/painel")
    check("idioma alterado para espanhol", "Hola, Jean" in pg.inner_text("h1"))
    check("idioma salvo no perfil", sql("select locale from profiles") == "es")
    pg.goto(BASE + "/conta")
    pg.select_option("select[name=locale]", "pt")
    pg.click("button[type=submit]:not([aria-label])")
    pg.wait_for_selector("[data-alert=success]")

    # 12. Outro usuário não acessa os dados
    ctx2 = b.new_context(viewport={"width": 390, "height": 844}, locale="pt-BR")
    p2 = ctx2.new_page()
    p2.goto(BASE + "/cadastro")
    p2.fill("input[name=fullName]", "Maria Outra"); p2.fill("input[name=email]", "maria@teste.com"); p2.fill("input[name=password]", "outrasenha123")
    p2.click("button[type=submit]:not([aria-label])")
    p2.wait_for_url("**/conta/assinatura")
    sql("update profiles set plan_id='teste' where plan_id='free'")
    r = p2.goto(f"{BASE}/assistente/{cid}")
    check("outro usuário recebe 404 na conversa alheia", r.status == 404)
    r = p2.goto(f"{BASE}/garagem/{vid}")
    check("outro usuário recebe 404 no veículo alheio", r.status == 404)
    resp = p2.request.post(f"{BASE}/api/assistant", data={"conversationId": cid, "message": "invasão"})
    check("API recusa conversa alheia", resp.status == 404, resp.status)
    p2.goto(BASE + "/painel")
    p2.screenshot(path=f"{SHOTS}/mobile-painel.png", full_page=True)
    p2.goto(BASE + "/assistente", wait_until="networkidle")
    p2.screenshot(path=f"{SHOTS}/mobile-assistente.png")
    p2.goto(BASE + "/garagem/novo")
    p2.screenshot(path=f"{SHOTS}/mobile-veiculo-form.png", full_page=True)

    # 13. Excluir conversa e veículo
    pg.goto(f"{BASE}/assistente/{cid}", wait_until="networkidle")
    pg.screenshot(path=f"{SHOTS}/assistente-desktop.png")
    pg.click("button[aria-label=Excluir]")
    pg.click("text=Confirmar exclusão")
    pg.wait_for_url(f"{BASE}/assistente")
    check("conversa excluída com mensagens", sql("select count(*) from conversations")+","+sql("select count(*) from messages") == "0,0")
    pg.goto(f"{BASE}/garagem/{vid}")
    pg.click("text=Excluir")
    pg.click("text=Confirmar exclusão")
    pg.wait_for_url(f"{BASE}/garagem")
    check("veículo excluído", sql("select count(*) from vehicles where user_id=(select id from auth.users where email='jean@teste.com')") == "0")

    # 14. Sair
    pg.goto(BASE + "/conta")
    pg.click("text=Sair da conta")
    pg.wait_for_url(BASE + "/")
    pg.goto(BASE + "/painel")
    check("após sair, painel exige login", "/entrar" in pg.url)

    # 15. Login com senha errada e certa
    pg.fill("input[name=email]", "jean@teste.com"); pg.fill("input[name=password]", "errada123")
    pg.click("button[type=submit]:not([aria-label])")
    pg.wait_for_selector("[data-alert=error]")
    check("senha errada mostra erro", "incorretos" in pg.inner_text("[data-alert=error]"))
    pg.fill("input[name=password]", "senhaforte123")
    pg.click("button[type=submit]:not([aria-label])")
    pg.wait_for_url("**/painel")
    check("login volta ao destino pedido", "/painel" in pg.url)

    # 16. Cadastro com confirmação de e-mail ativada
    ctx3 = b.new_context(locale="pt-BR")
    p3 = ctx3.new_page()
    p3.goto(BASE + "/cadastro")
    p3.fill("input[name=fullName]", "Oficina Teste"); p3.fill("input[name=email]", "oficina+confirm@teste.com"); p3.fill("input[name=password]", "oficina12345")
    p3.click("button[type=submit]:not([aria-label])")
    p3.wait_for_selector("text=Confirme seu e-mail", timeout=10000)
    check("cadastro com confirmação pede para verificar o e-mail", "oficina+confirm@teste.com" in p3.inner_text("body"))
    check("tipo de conta mecânico salvo", sql("select account_type from profiles where full_name='Oficina Teste'") == "mechanic")

    # 18. Veículo identificado na conversa e salvo na garagem
    sql("update profiles set plan_id='teste' where plan_id='free'")
    sql("delete from usage_events")
    p2.goto(BASE + "/assistente", wait_until="networkidle")
    p2.fill("textarea", "Minha Hilux 2.8 2015 está com P0401")
    p2.click("button[aria-label=Enviar]")
    p2.wait_for_url(re.compile(r".*/assistente/[0-9a-f-]{36}$"), timeout=20000)
    cid2 = p2.url.rsplit("/", 1)[1]
    wait_js(p2, "document.body.innerText.includes('Hipóteses em análise')", timeout=15000)
    p2.click("button:has(svg.lucide-clipboard-list)")
    p2.wait_for_selector("text=Salvar veículo")
    p2.screenshot(path=f"{SHOTS}/mobile-diagnostico.png")
    p2.click("text=Salvar veículo")
    p2.wait_for_url("**/garagem/novo?*")
    check("formulário vem preenchido com o veículo identificado", p2.input_value("input[name=make]") == "Toyota" and p2.input_value("input[name=year]") == "2015")
    p2.select_option("select[name=fuel]", "diesel"); p2.fill("input[name=mileage]", "150000")
    p2.click("button[type=submit]:not([aria-label])")
    p2.wait_for_url(f"**/assistente/{cid2}")
    check("veículo salvo e vinculado à conversa", sql(f"select v.model from conversations c join vehicles v on v.id=c.vehicle_id where c.id='{cid2}'") == "Hilux")

    # 17. Botão parar durante a resposta
    pg.goto(BASE + "/assistente", wait_until="networkidle")
    sql("delete from usage_events")
    pg.fill("textarea", "Teste do botão parar com uma resposta longa")
    pg.click("button[aria-label=Enviar]")
    try:
        pg.click("button[aria-label=Parar]", timeout=3000)
    except Exception:
        pass  # a resposta de teste é curta e pode terminar antes do clique
    pg.wait_for_selector("button[aria-label=Enviar]", timeout=10000)
    pg.wait_for_timeout(1500)
    saved = sql("select count(*) from messages m join conversations c on c.id=m.conversation_id where c.title like 'Teste do botão parar%'")
    check("parar mantém a resposta parcial ou desfaz por completo", saved in ("0", "2"), saved)
    check("nenhum erro de JavaScript nas páginas", not errors, errors[:3])
    b.close()

passed = sum(1 for _, ok in results if ok)
print(f"\n{passed}/{len(results)} testes passaram")
