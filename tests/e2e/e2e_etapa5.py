"""
Testes de ponta a ponta da Etapa 5: planos e assinaturas, painel administrativo,
área da oficina (clientes, veículos, OS, PDF, agenda, relatórios, equipe),
contato/suporte, páginas legais, PWA, SEO, cabeçalhos de segurança, exportação
e exclusão de conta. Usa o simulador do Supabase (RLS real no PostgreSQL) e o
simulador da OpenAI. Nenhum resultado aqui substitui o teste com os serviços reais.
"""
import json, os, re, subprocess, time, urllib.request
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE", "http://localhost:3100")

# O site abre em espanhol sem escolha salva: os contextos de teste em pt-BR gravam a escolha "pt" (como quem tocou em PT).
from playwright.sync_api import Browser as _Browser
_orig_new_context = _Browser.new_context
def _new_context(self, *a, **kw):
    c = _orig_new_context(self, *a, **kw)
    loc = (kw.get("locale") or "pt-BR")[:2]
    c.add_cookies([{"name": "torq_locale", "value": "es" if loc == "es" else "pt", "url": BASE}])
    return c
_Browser.new_context = _new_context

SHOTS = os.environ.get("SHOTS", "/tmp/torq-e2e5")
results = []


def wait_js(page, expr, timeout=30000):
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


def http(path, method="GET"):
    req = urllib.request.Request(BASE + path, method=method)
    try:
        with urllib.request.urlopen(req) as r:
            return r.status, {k.lower(): v for k, v in r.headers.items()}, r.read()
    except urllib.error.HTTPError as e:
        return e.code, {k.lower(): v for k, v in e.headers.items()}, e.read()


def signup(pg, name, email, url="/cadastro"):
    pg.goto(BASE + url, wait_until="networkidle")
    pg.fill("input[name=fullName]", name)
    pg.fill("input[name=email]", email)
    pg.fill("input[name=password]", "senhaforte123")
    pg.click("button[type=submit]:not([aria-label])")


def login(pg, email, password="senhaforte123"):
    pg.goto(BASE + "/entrar", wait_until="networkidle")
    pg.fill("input[name=email]", email)
    pg.fill("input[name=password]", password)
    pg.click("button[type=submit]:not([aria-label])")


def main_text(pg):
    return pg.inner_text("body")


subprocess.run(["mkdir", "-p", SHOTS])

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    csp_errors, page_errors = [], []

    def watch(page):
        page.on("pageerror", lambda e: page_errors.append(page.url + " :: " + str(e)[:80]))
        page.on("console", lambda m: csp_errors.append(m.text) if m.type == "error" and "Content Security Policy" in m.text else None)
        return page

    # ------------------------------------------------------------------ 1. Site público, SEO, PWA e cabeçalhos
    st, h, body = http("/")
    check("site responde 200", st == 200)
    csp = h.get("content-security-policy", "")
    check("CSP ativa e sem 'unsafe-eval' em produção", "default-src 'self'" in csp and "unsafe-eval" not in csp and "frame-ancestors 'none'" in csp, csp)
    check("cabeçalhos de segurança (nosniff, DENY, HSTS)", h.get("x-content-type-options") == "nosniff" and h.get("x-frame-options") == "DENY" and "max-age" in h.get("strict-transport-security", ""))
    check("cabeçalho X-Powered-By removido", "x-powered-by" not in h)
    html = body.decode()
    check("manifest e ícone Apple no HTML", 'rel="manifest"' in html and "apple-touch-icon" in html or "apple-icon" in html)
    check("metadados Open Graph", 'property="og:title"' in html and 'property="og:image"' in html)
    check("link canônico da página inicial", 'rel="canonical"' in html)
    st, h, body = http("/robots.txt")
    check("robots.txt bloqueia áreas privadas", st == 200 and b"Disallow: /admin" in body and b"Disallow: /api/" in body and b"Sitemap:" in body)
    st, h, body = http("/sitemap.xml")
    check("sitemap.xml lista páginas públicas", st == 200 and b"/terminos" in body and b"/contacto" in body and b"/painel" not in body)
    st, h, body = http("/manifest.webmanifest")
    man = json.loads(body)
    check("manifest PWA válido (standalone, ícones 192/512 e maskable)", man["display"] == "standalone" and {i["sizes"] for i in man["icons"]} >= {"192x192", "512x512"} and any(i.get("purpose") == "maskable" for i in man["icons"]))
    for icon in man["icons"]:
        s2, h2, _ = http(icon["src"])
        check(f"ícone {icon['src']} disponível", s2 == 200 and h2.get("content-type", "").startswith("image/png"))
    s2, h2, swb = http("/sw.js")
    check("service worker publicado sem cache", s2 == 200 and "no-cache" in h2.get("cache-control", "") and b"offline.html" in swb)
    s2, _, off = http("/offline.html")
    check("página offline disponível", s2 == 200 and "Sem conexão".encode() in off)
    s2, h2, og = http("/opengraph-image")
    check("imagem de compartilhamento (1200x630) gerada", s2 == 200 and h2.get("content-type") == "image/png" and og[16:24] == bytes([0, 0, 4, 176, 0, 0, 2, 118]))
    s2, _, hb = http("/api/health")
    hj = json.loads(hb)
    check("verificação de saúde sem segredos", s2 == 200 and hj["status"] == "ok" and "sk-" not in hb.decode() and "test-service-key" not in hb.decode())

    vis = watch(b.new_context(viewport={"width": 1366, "height": 860}, locale="pt-BR").new_page())
    vis.goto(BASE + "/", wait_until="networkidle")
    txt = main_text(vis)
    check("planos novos na página inicial (só pagos, antigos fora)", all(n in txt for n in ["TORQ MOTOS", "TORQ MOTO + CARRO", "TORQ BUSINESS TOTAL"]) and "TORQ START" not in txt and "TORQ FREE" not in txt and "Sem plano" not in txt)
    check("site sem oferta grátis nem seção de motoristas", "começar grátis" not in txt.lower() and "conta gratuita" not in txt.lower() and "Para motoristas" not in txt)
    check("preço mensal do MOTOS em dólar", "US$39" in txt.replace(" ", "").replace("\n", "") or "US$ 39" in txt)
    ptxt = vis.inner_text("#planos")
    # Seletor do tipo de oficina (29/11): começa em Motos (3 planos); "Todos los planes" mostra os 8
    seg_motos = vis.locator("#planos [data-testid^=plan-card-]").count()
    vis.click("#planos [data-testid=segment-all]"); vis.wait_for_timeout(300)
    check("site: Motos mostra 3 planos e 'todos' mostra os 8", seg_motos == 3 and vis.locator("#planos [data-testid^=plan-card-]").count() == 8 and "TORQ HEAVY PLUS" in vis.inner_text("#planos") and vis.locator("#planos [role=tab]").count() == 0)
    check("seção de especialidades com motos, carros, caminhões e máquinas", vis.locator("#especialidades article").count() == 4 and "carretas" in vis.inner_text("#especialidades"))
    vis.click("#planos [data-testid=interval-year]")
    check("alternar para anual mostra preço anual", "390" in vis.inner_text("#planos [data-testid=plan-card-motos] [data-testid=plan-price]"))
    vis.screenshot(path=f"{SHOTS}/home-planos.png", full_page=False)

    vis.goto(BASE + "/termos", wait_until="networkidle")
    t = main_text(vis)
    check("termos de uso publicados", "Termos de uso" in vis.inner_text("h1") and "Planos, pagamentos e renovação" in t and "Ley 1334/1998" in t)
    vis.goto(BASE + "/privacidade", wait_until="networkidle")
    t = main_text(vis)
    check("política de privacidade cita Ley 7593/2025 e LGPD", "7593/2025" in t and "LGPD" in t and "12 meses" in t)
    check("rodapé com link de contato", vis.locator("footer a[href='/contato']").count() == 1)

    # Service worker: só no aplicativo instalado (B1). No navegador comum, nenhum registro.
    vis.goto(BASE + "/", wait_until="networkidle"); vis.wait_for_timeout(1500)
    check("navegador comum não registra service worker", vis.evaluate("navigator.serviceWorker.getRegistrations().then(r => r.length)") == 0)
    app_ctx = vis.context.browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, locale="pt-BR")
    # Simula o aplicativo instalado (tela cheia): display-mode standalone
    app_ctx.add_init_script("""(() => { const o = window.matchMedia.bind(window);
      window.matchMedia = (q) => q.includes('display-mode: standalone')
        ? { matches: true, media: q, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return false; } }
        : o(q); })();""")
    app = app_ctx.new_page()
    app.goto(BASE + "/", wait_until="networkidle")
    wait_js(app, "navigator.serviceWorker && Promise.race([navigator.serviceWorker.ready.then(() => true), new Promise((r) => setTimeout(() => r(false), 2000))])", 15000)
    app.reload(wait_until="networkidle")
    check("service worker registrado e controlando a página (aplicativo instalado)", app.evaluate("!!navigator.serviceWorker.controller"))
    app_ctx.set_offline(True)
    try:
        app.goto(BASE + "/termos")
    except Exception:
        pass
    check("sem internet mostra a página offline", "Sem conexão" in app.content())
    app_ctx.set_offline(False); app_ctx.close()

    # Contato (visitante)
    vis.goto(BASE + "/contato", wait_until="networkidle")
    check("contato mostra e-mail de suporte configurado", "suporte@exemplo-teste.com" in main_text(vis))
    vis.click("button[type=submit]")
    vis.fill("input[name=name]", "Visitante Teste")
    vis.fill("input[name=email]", "visitante@teste.com")
    vis.select_option("select[name=topic]", "billing")
    vis.fill("input[name=subject]", "Dúvida sobre o plano anual")
    vis.fill("textarea[name=message]", "Gostaria de saber se posso pagar o plano anual por transferência.")
    vis.click("button[type=submit]")
    vis.wait_for_selector("[data-alert=success]", timeout=15000)
    check("mensagem de contato enviada", "visitante@teste.com" in vis.inner_text("[data-alert=success]"))
    check("chamado gravado no banco", sql("select topic||'|'||status from support_tickets") == "billing|open")
    vis.screenshot(path=f"{SHOTS}/contato-enviado.png")

    # ------------------------------------------------------------------ 2. Assinatura pedida pelo site
    ctx = b.new_context(viewport={"width": 1366, "height": 860}, locale="pt-BR")
    pg = watch(ctx.new_page())
    pg.goto(BASE + "/", wait_until="networkidle")
    pg.click("#planos [data-testid=plan-card-moto_carro] a")
    pg.wait_for_url("**/cadastro?*")
    check("botão do plano leva ao cadastro com o plano", "plano=moto_carro" in pg.url and "periodo=mensal" in pg.url)
    pg.fill("input[name=fullName]", "Cliente Assinante")
    pg.fill("input[name=email]", "cliente@teste.com")
    pg.fill("input[name=password]", "senhaforte123")
    pg.click("button[type=submit]:not([aria-label])")
    pg.wait_for_url("**/conta/assinatura?*")
    check("após cadastro abre a confirmação do pedido", "Confirmar pedido" in main_text(pg) and "US$ 85" in main_text(pg))
    pg.click("button:has-text('Confirmar pedido')")
    pg.wait_for_url(re.compile(r".*/conta/assinatura$"))
    pg.wait_for_selector("text=Pedido aguardando pagamento")
    check("sem instruções configuradas, avisa para falar com suporte", "ainda não foram configuradas" in main_text(pg))
    uid = sql("select id from auth.users where email='cliente@teste.com'")
    check("pedido gravado: assinatura pendente + cobrança pendente", sql(f"select s.status||'|'||s.plan_id||'|'||p.status||'|'||p.amount from subscriptions s join payments p on p.subscription_id=s.id where s.user_id='{uid}'") == "pending|moto_carro|pending|85.00")
    check("sem plano ativo antes do pagamento", sql(f"select plan_id from profiles where id='{uid}'") == "free")
    pg.screenshot(path=f"{SHOTS}/assinatura-pendente.png", full_page=True)

    # Tipos de conta: Mecânico (padrão) x Oficina
    check("cadastro pelo MOTO + CARRO cria conta Mecânico", sql(f"select account_type from profiles where id='{uid}'") == "mechanic")
    plans_txt = main_text(pg)
    check("mecânico vê os 8 planos novos e nenhum antigo", "TORQ MOTOS" in plans_txt and "TORQ BUSINESS TOTAL" in plans_txt and "TORQ START" not in plans_txt and pg.locator("[data-testid^=plan-card-]").count() == 8)
    pg.goto(BASE + "/conta/assinatura?plano=business&periodo=mensal", wait_until="networkidle")
    check("plano antigo (BUSINESS) não pode ser pedido pela página", "Confirmar pedido" not in main_text(pg))
    pg.goto(BASE + "/conta/assinatura?plano=heavy&periodo=mensal", wait_until="networkidle")
    check("plano antigo (HEAVY) não pode ser pedido pela página", "Confirmar pedido" not in main_text(pg))
    check("cadastro pelo site grava segmento Leves", sql(f"select segment from profiles where id='{uid}'") == "light")

    hctx = b.new_context(viewport={"width": 390, "height": 844}, locale="pt-BR")
    hp = watch(hctx.new_page())
    hp.goto(BASE + "/cadastro?plano=heavy_plus&periodo=semestral&perfil=oficina", wait_until="networkidle")
    check("link do HEAVY PLUS já marca Oficina, Caminhões e Máquinas (segmento pesados)", hp.locator("input[name=segment]").input_value() == "heavy" and hp.locator("input[name=specialties][value=caminhoes]").is_checked() and hp.locator("input[name=specialties][value=maquinas]").is_checked() and hp.locator("input[name=accountType][value=workshop]").is_checked())
    hp.fill("input[name=fullName]", "Diesel Center")
    hp.fill("input[name=email]", "diesel@teste.com")
    hp.fill("input[name=password]", "senhaforte123")
    hp.click("button[type=submit]:not([aria-label])")
    hp.wait_for_url("**/conta/assinatura?*")
    huid = sql("select id from auth.users where email='diesel@teste.com'")
    check("cadastro de pesados grava segmento e tipo", sql(f"select segment||'|'||account_type from profiles where id='{huid}'") == "heavy|workshop")
    check("pesados: pedido semestral do HEAVY PLUS aberto com o valor", "Confirmar pedido" in main_text(hp) and "US$ 825" in main_text(hp) and "semestral" in main_text(hp))
    hp.click("button:has-text('Confirmar pedido')")
    hp.wait_for_selector("text=Pedido aguardando pagamento")
    check("pedido do HEAVY PLUS gravado (semestral, com cotação)", sql(f"select s.plan_id||'|'||s.status||'|'||s.billing_interval||'|'||p.amount from subscriptions s join payments p on p.subscription_id=s.id where s.user_id='{huid}'") == "heavy_plus|pending|semester|825.00")
    htxt = main_text(hp)
    check("conta de pesados também vê os 8 planos", "TORQ MOTOS" in htxt and "TORQ START" not in htxt)
    hp.screenshot(path=f"{SHOTS}/assinatura-heavy.png", full_page=True)
    hctx.close()
    pg.goto(BASE + "/conta", wait_until="networkidle")
    check("conta mostra o tipo Mecânico (somente leitura)", pg.locator("input[value='Mecânico'][disabled]").count() == 1 and pg.locator("select[name=accountType], input[name=accountType]").count() == 0)
    try:
        sql_err = subprocess.run(["psql", "-h", "/tmp", "-p", "5499", "-U", "postgres", "-d", "e2e", "-tAc",
            f"set role authenticated; select set_config('request.jwt.claims', '{{\"sub\":\"{uid}\",\"role\":\"authenticated\"}}', false); update public.profiles set account_type='workshop' where id='{uid}'"],
            capture_output=True, text=True)
        check("usuário não altera o próprio tipo de conta no banco", "permission denied" in sql_err.stderr)
    except Exception as e:
        check(f"usuário não altera o próprio tipo de conta no banco ({e})", False)

    wctx = b.new_context(viewport={"width": 390, "height": 844}, locale="pt-BR")
    wp = watch(wctx.new_page())
    wp.goto(BASE + "/cadastro?perfil=oficina", wait_until="networkidle")
    check("cadastro tem só Mecânico e Oficina", wp.locator("input[name=accountType]").count() == 2 and "Motorista" not in main_text(wp))
    check("link de oficina já marca Oficina", wp.locator("input[name=accountType][value=workshop]").is_checked())
    wp.goto(BASE + "/cadastro", wait_until="networkidle")
    check("cadastro sem perfil começa em Mecânico", wp.locator("input[name=accountType][value=mechanic]").is_checked())
    wp.click("label:has(input[value=workshop])")
    wp.fill("input[name=fullName]", "Oficina Paraguai")
    wp.fill("input[name=email]", "dono-oficina@teste.com")
    wp.fill("input[name=password]", "senhaforte123")
    wp.click("button[type=submit]:not([aria-label])")
    wp.wait_for_url("**/conta/assinatura")
    wuid = sql("select id from auth.users where email='dono-oficina@teste.com'")
    check("cadastro como Oficina grava o tipo Oficina", sql(f"select account_type from profiles where id='{wuid}'") == "workshop")
    wtxt = main_text(wp)
    check("oficina vê os 8 planos novos", "TORQ MOTOS" in wtxt and "TORQ BUSINESS TOTAL" in wtxt and "TORQ START" not in wtxt)
    check("oficina vê o menu Oficina mesmo sem plano", wp.locator("nav a[href='/oficina']").count() >= 1)
    wp.goto(BASE + "/oficina", wait_until="networkidle")
    check("oficina sem plano: pede para escolher um plano", "faz parte de todos os planos" in main_text(wp))
    wp.goto(BASE + "/painel", wait_until="networkidle")
    check("painel da oficina tem atalho para a área da oficina", wp.locator("a[href='/oficina']:has-text('Área da oficina')").count() >= 1)
    wp.screenshot(path=f"{SHOTS}/painel-oficina-celular.png", full_page=True)
    wctx.close()

    # Área de administração protegida
    st = pg.goto(BASE + "/admin").status
    check("usuário comum não acessa /admin (404)", st == 404)

    # ------------------------------------------------------------------ 3. Administrador
    actx = b.new_context(viewport={"width": 1366, "height": 860}, locale="pt-BR")
    ad = watch(actx.new_page())
    signup(ad, "Admin TORQ", "admin@teste.com")
    ad.wait_for_url("**/conta/assinatura")
    sql("insert into admins (user_id) select id from auth.users where email='admin@teste.com'")
    ad.goto(BASE + "/admin", wait_until="networkidle")
    t = main_text(ad)
    check("painel admin abre para administrador", "usuários" in t.lower() and "assinaturas ativas" in t.lower())
    users_total = sql("select count(*) from auth.users")
    check("métrica de usuários confere com o banco", re.search(rf"usuários\s*\n\s*{users_total}\b", t, re.I) is not None, users_total)
    pend = sql("select count(*) from payments where status='pending'")
    check("cobrança pendente aparece nas métricas", re.search(rf"cobranças pendentes\s*\n\s*{pend}\b", t, re.I) is not None, pend)
    ad.screenshot(path=f"{SHOTS}/admin-visao-geral.png", full_page=True)
    check("menu do sistema mostra Administração para admin", ad.goto(BASE + "/painel") and ad.locator("a[href='/admin']").count() >= 1)

    # Instruções de pagamento
    ad.goto(BASE + "/admin/configuracoes", wait_until="networkidle")
    ad.fill("textarea[name=payment_instructions]", "Transferência para a conta da empresa. Envie o comprovante pelo contato.")
    ad.click("button:has-text('Salvar')")
    ad.wait_for_selector("[data-alert=success]")
    pg.goto(BASE + "/conta/assinatura", wait_until="networkidle")
    check("usuário vê as instruções de pagamento", "Transferência para a conta da empresa" in main_text(pg))

    # Confirmar pagamento
    ad.goto(BASE + "/admin/usuarios?q=cliente", wait_until="networkidle")
    ad.click("a:has-text('Cliente Assinante')")
    ad.wait_for_url("**/admin/usuarios/*")
    ad.fill("input[name=reference]", "TRF-0001")
    ad.click("button:has-text('Confirmar pagamento')")
    ad.wait_for_selector("text=Pagamento confirmado")
    check("pagamento confirmado ativa a assinatura", sql(f"select status from subscriptions where user_id='{uid}'") == "active")
    check("plano do perfil passa a MOTO + CARRO", sql(f"select plan_id from profiles where id='{uid}'") == "moto_carro")
    check("período de 1 mês registrado", sql(f"select (current_period_end - current_period_start) between interval '28 days' and interval '31 days' from subscriptions where user_id='{uid}'") == "t")
    pg.goto(BASE + "/conta/assinatura", wait_until="networkidle")
    t = main_text(pg)
    check("usuário vê assinatura ativa e pagamento no histórico", "Ativa" in t and "Pago" in t)
    pg.goto(BASE + "/painel", wait_until="networkidle")
    check("limite do painel passa a 200 diagnósticos", "0 de 200" in main_text(pg) and "diagnósticos do mês" in main_text(pg).lower())

    # Cancelar e manter
    pg.goto(BASE + "/conta/assinatura", wait_until="networkidle")
    pg.click("button:has-text('Cancelar assinatura')")
    pg.locator("button:has-text('Cancelar assinatura')").last.click()
    pg.wait_for_selector("text=Cancelamento agendado")
    check("cancelamento agendado para o fim do período", sql(f"select cancel_at_period_end from subscriptions where user_id='{uid}' and status='active'") == "t")
    pg.click("button:has-text('Manter assinatura')")
    pg.wait_for_selector("button:has-text('Cancelar assinatura')")
    check("assinatura mantida", sql(f"select cancel_at_period_end from subscriptions where user_id='{uid}' and status='active'") == "f")

    # Renovação
    sql(f"update subscriptions set current_period_end = now() + interval '2 days' where user_id='{uid}' and status='active'")
    old_end = sql(f"select current_period_end from subscriptions where user_id='{uid}' and status='active'")
    ad.goto(BASE + "/admin/configuracoes", wait_until="networkidle")
    ad.click("button:has-text('Executar rotina agora')")
    ad.wait_for_selector("[data-alert=success]")
    check("rotina gera cobrança de renovação", sql(f"select count(*) from payments where user_id='{uid}' and kind='renewal' and status='pending'") == "1")
    pg.goto(BASE + "/conta/assinatura", wait_until="networkidle")
    check("usuário vê a renovação a pagar", "Renovação" in main_text(pg))
    pg.goto(BASE + "/garagem", wait_until="networkidle")
    check("aviso de renovação aparece em todo o sistema", "A renovação do plano TORQ MOTO + CARRO vence em" in main_text(pg) and pg.locator("a:has-text('Ver como pagar')").count() == 1)
    ad.goto(BASE + f"/admin/usuarios/{uid}", wait_until="networkidle")
    ad.click("button:has-text('Confirmar pagamento')")
    ad.wait_for_selector("text=Pagamento confirmado")
    check("renovação estende o período a partir do vencimento anterior", sql(f"select (current_period_end - '{old_end}'::timestamptz) between interval '28 days' and interval '31 days' from subscriptions where user_id='{uid}' and status='active'") == "t")

    # Atraso (dentro da carência) e vencimento
    sql(f"update subscriptions set current_period_end = now() - interval '2 days' where user_id='{uid}' and status='active'")
    ad.goto(BASE + "/admin/configuracoes", wait_until="networkidle")
    ad.click("button:has-text('Executar rotina agora')")
    ad.wait_for_selector("[data-alert=success]")
    check("vencida sem pagamento: assinatura em atraso", sql(f"select status from subscriptions where user_id='{uid}' order by created_at desc limit 1") == "past_due")
    pg.goto(BASE + "/painel", wait_until="networkidle")
    check("aviso de atraso com prazo da carência", "Pagamento da assinatura em atraso" in main_text(pg))
    sql(f"update subscriptions set current_period_end = now() - interval '10 days' where user_id='{uid}' and status='past_due'")
    ad.goto(BASE + "/admin/configuracoes", wait_until="networkidle")
    ad.click("button:has-text('Executar rotina agora')")
    ad.wait_for_selector("[data-alert=success]")
    check("aviso de renovação some depois do pagamento", (pg.goto(BASE + "/painel", wait_until="networkidle") and "A renovação do plano" not in main_text(pg)))
    check("sem pagamento após a carência: assinatura vencida", sql(f"select status from subscriptions where user_id='{uid}' order by created_at desc limit 1") == "expired")
    check("plano volta a sem plano", sql(f"select plan_id from profiles where id='{uid}'") == "free")

    # Suspensão
    ad.goto(BASE + f"/admin/usuarios/{uid}", wait_until="networkidle")
    ad.fill("input[name=reason]", "Teste de suspensão")
    ad.click("button:has-text('Suspender')")
    ad.wait_for_selector("text=Reativar conta")
    pg.goto(BASE + "/painel", wait_until="networkidle")
    check("usuário suspenso vê aviso com motivo", "Conta suspensa" in main_text(pg) and "Teste de suspensão" in main_text(pg))
    r = pg.request.post(BASE + "/api/assistant", data={"message": "teste"})
    check("API do assistente bloqueada para conta suspensa (403)", r.status == 403 and "account_suspended" in r.text())
    ad.click("button:has-text('Reativar')")
    ad.wait_for_selector("text=Suspender conta")
    pg.goto(BASE + "/painel", wait_until="networkidle")
    check("reativação devolve o acesso", "Conta suspensa" not in main_text(pg))

    # Planos (edição)
    ad.goto(BASE + "/admin/planos", wait_until="networkidle")
    form = ad.locator("form:has(input[name=id][value=moto_carro])")
    form.locator("input[name=price_monthly_usd]").fill("86")
    form.locator("button:has-text('Salvar plano')").click()
    ad.wait_for_selector("[data-alert=success]")
    check("admin altera preço do plano e semestral/anual recalculam", sql("select price_monthly_usd||'|'||price_semiannual_usd||'|'||price_yearly_usd from plans where id='moto_carro'") == "86.00|473.00|860.00")
    vis.goto(BASE + "/", wait_until="networkidle")
    check("novo preço aparece no site", "US$ 86" in vis.inner_text("#planos [data-testid=plan-card-moto_carro]"))
    sql("update plans set price_monthly_usd=85 where id='moto_carro'")

    # Suporte
    ad.goto(BASE + "/admin/suporte", wait_until="networkidle")
    check("chamado aparece para o admin", "Dúvida sobre o plano anual" in main_text(ad))
    ad.select_option("select[name=status]", "answered")
    ad.fill("textarea[name=admin_note]", "Respondido por e-mail.")
    ad.click("button:has-text('Salvar')")
    ad.wait_for_selector("[data-alert=success]")
    check("status do chamado atualizado", sql("select status from support_tickets") == "answered")
    ad.screenshot(path=f"{SHOTS}/admin-suporte.png", full_page=True)

    # ------------------------------------------------------------------ 4. Oficina
    pg.goto(BASE + "/oficina", wait_until="networkidle")
    check("conta Mecânico: área da oficina exclusiva para contas Oficina", "exclusiva para contas do tipo Oficina" in main_text(pg))
    check("menu não mostra Oficina para Mecânico", pg.locator("aside a[href='/oficina']").count() == 0)
    ad.goto(BASE + f"/admin/usuarios/{uid}", wait_until="networkidle")
    ad.select_option("select[name=plan]", "pro")
    ad.click("button:has-text('Aplicar plano')")
    ad.wait_for_selector("[data-alert=success]")
    check("cortesia PRO aplicada pelo admin", sql(f"select plan_id from profiles where id='{uid}'") == "pro")
    r = subprocess.run(["psql", "-h", "/tmp", "-p", "5499", "-U", "postgres", "-d", "e2e", "-tAc", f"insert into workshops (owner_id, name) values ('{uid}', 'Teste')"], capture_output=True, text=True)
    check("banco recusa oficina criada por conta Mecânico", "workshop_account_required" in r.stderr)
    pg.goto(BASE + "/oficina", wait_until="networkidle")
    check("Mecânico com PRO continua sem a área da oficina", "exclusiva para contas do tipo Oficina" in main_text(pg))
    ad.goto(BASE + f"/admin/usuarios/{uid}", wait_until="networkidle")
    ad.select_option("select[name=type]", "workshop")
    ad.click("button:has-text('Alterar tipo')")
    ad.wait_for_selector("[data-alert=success]")
    check("admin muda a conta para Oficina", sql(f"select account_type from profiles where id='{uid}'") == "workshop")

    pg.goto(BASE + "/oficina", wait_until="networkidle")
    check("menu mostra Oficina com plano PRO", pg.locator("aside a[href='/oficina']").count() == 1)
    pg.fill("input[name=name]", "Oficina Santa Rita")
    pg.fill("input[name=phone]", "0981 000 000")
    pg.fill("input[name=city]", "Santa Rita")
    pg.click("button:has-text('Criar oficina')")
    pg.wait_for_selector("nav[aria-label=Oficina]")
    ws = sql("select id from workshops")
    check("oficina criada com o dono na equipe", ws != "" and sql("select role from workshop_members") == "owner")

    pg.goto(BASE + "/oficina/clientes/novo", wait_until="networkidle")
    pg.fill("input[name=name]", "João Cliente")
    pg.fill("input[name=phone]", "0982 111 222")
    pg.click("button:has-text('Salvar')")
    pg.wait_for_url(re.compile(r".*/oficina/clientes/[0-9a-f-]{36}$"))
    client_url = pg.url
    pg.click("summary:has-text('Adicionar veículo')")
    pg.fill("input[name=make]", "Toyota")
    pg.fill("input[name=model]", "Hilux")
    pg.fill("input[name=year]", "2015")
    pg.fill("input[name=plate]", "abc123")
    pg.fill("input[name=mileage]", "150000")
    pg.click("form:has(input[name=client_id]) button[type=submit]")
    pg.wait_for_selector("a[href^='/oficina/veiculos/']")
    check("veículo do cliente salvo (placa em maiúsculas)", sql("select plate from shop_vehicles") == "ABC123")

    pg.goto(BASE + "/oficina/clientes?q=ABC", wait_until="networkidle")
    check("busca de cliente pela placa", "João Cliente" in main_text(pg))
    pg.goto(BASE + "/oficina/clientes?q=inexistente", wait_until="networkidle")
    check("busca sem resultado", "Nenhum resultado para a busca" in main_text(pg))

    pg.goto(client_url, wait_until="networkidle")
    pg.click("a:has-text('Nova OS')")
    pg.wait_for_url("**/oficina/os/nova?*")
    pg.fill("textarea[name=complaint]", "Barulho ao frear")
    pg.fill("input[name=mileage]", "151200")
    pg.click("button:has-text('Nova ordem de serviço')")
    pg.wait_for_url(re.compile(r".*/oficina/os/[0-9a-f-]{36}$"))
    order_id = pg.url.rsplit("/", 1)[1]
    check("OS nº 1 aberta", "OS nº 1" in pg.inner_text("h1"))
    check("quilometragem do veículo atualizada pela OS", sql("select mileage from shop_vehicles") == "151200")

    def add_item(kind, desc, qty, price):
        pg.select_option("select[name=kind]", kind)
        pg.fill("input[name=description]", desc)
        pg.fill("input[name=quantity]", qty)
        pg.fill("input[name=unit_price]", price)
        pg.click("form:has(input[name=order_id]) button[type=submit]")
        wait_js(pg, f"document.body.innerText.includes({json.dumps(desc)})", 15000)

    add_item("labor", "Troca de pastilhas", "1", "150.000")
    add_item("part", "Pastilha de freio", "2", "85.000")
    wait_js(pg, "document.querySelector('[data-testid=order-total]').innerText.includes('320.000')", 15000)
    check("total da OS calculado (Gs. 320.000)", "Gs." in pg.inner_text("[data-testid=order-total]") and sql(f"select total from service_orders where id='{order_id}'") == "320000.00")
    pg.select_option("select[name=status]", "delivered")
    pg.fill("textarea[name=diagnosis]", "Pastilhas dianteiras no limite; discos dentro da medida.")
    pg.click("form:has(input[name=id]) button:has-text('Salvar')")
    pg.wait_for_selector("text=Salvo.")
    time.sleep(0.5)
    check("formulário mostra a situação salva (Entregue) depois de salvar", pg.input_value("form:has(input[name=id]) select[name=status]") == "delivered")
    check("OS entregue registra data de fechamento", sql(f"select status||'|'||(closed_at is not null) from service_orders where id='{order_id}'") == "delivered|true")
    pg.screenshot(path=f"{SHOTS}/oficina-os.png", full_page=True)

    r = pg.request.get(BASE + f"/api/oficina/os/{order_id}/pdf")
    ok_pdf = r.status == 200 and r.headers.get("content-type") == "application/pdf"
    pdf_txt = ""
    if ok_pdf:
        open("/tmp/os.pdf", "wb").write(r.body())
        pdf_txt = subprocess.run(["pdftotext", "-layout", "/tmp/os.pdf", "-"], capture_output=True, text=True).stdout
        subprocess.run(["pdftoppm", "-png", "-r", "70", "-f", "1", "-l", "1", "/tmp/os.pdf", f"{SHOTS}/os-pdf"])
    check("PDF da OS gerado", ok_pdf)
    check("PDF contém oficina, cliente, veículo, itens e total", all(x in pdf_txt for x in ["Oficina Santa Rita", "João Cliente", "Hilux", "ABC123", "Troca de pastilhas", "320.000", "00001"]), pdf_txt[:300])

    # Agenda: 08:00 no horário da oficina (Paraguai, UTC-3)
    pg.goto(BASE + "/oficina/agenda", wait_until="networkidle")
    pg.fill("input[name=title]", "Alinhamento e balanceamento")
    pg.fill("input[name=start]", "08:00")
    pg.select_option("select[name=duration]", "60")
    pg.select_option("form:has(input[name=title]) select[name=client_id]", label="João Cliente")
    pg.click("button:has-text('Novo agendamento')")
    wait_js(pg, "document.body.innerText.includes('08:00–09:00')", 15000)
    check("agendamento mostrado às 08:00–09:00", "08:00–09:00" in main_text(pg))
    check("horário salvo em UTC corretamente (11:00Z)", sql("select to_char(starts_at at time zone 'UTC','HH24:MI') from appointments") == "11:00")
    pg.select_option("li:has-text('Alinhamento') select", "done")
    wait_js(pg, "true", 100)
    time.sleep(1.5)
    check("status do agendamento alterado", sql("select status from appointments") == "done")
    pg.screenshot(path=f"{SHOTS}/oficina-agenda.png", full_page=True)

    # Relatórios
    pg.goto(BASE + "/oficina/relatorios", wait_until="networkidle")
    t = main_text(pg)
    check("relatório do mês com faturamento e serviço mais feito", "320.000" in t and "Troca de pastilhas" in t)
    r = pg.request.get(BASE + "/oficina/relatorios".replace("/oficina", "/api/oficina"))
    csv = r.body().decode("utf-8-sig")
    check("CSV exportado com a OS entregue", r.status == 200 and "João Cliente" in csv and "320000.00" in csv and ";" in csv)
    pg.goto(BASE + "/oficina", wait_until="networkidle")
    check("painel da oficina mostra faturamento do mês", "320.000" in main_text(pg))

    # Equipe: PRO permite só o responsável
    pg.goto(BASE + "/oficina/configuracoes", wait_until="networkidle")
    pg.fill("input[name=email][type=email]:near(:text('E-mail de quem já tem conta'))", "admin@teste.com")
    pg.click("button:has-text('Convidar para a equipe')")
    pg.wait_for_selector("[data-alert=error]")
    check("limite de equipe do plano PRO respeitado", "Limite" in pg.inner_text("[data-alert=error]"))

    # Outra conta não vê a OS
    octx = b.new_context(viewport={"width": 1366, "height": 860}, locale="pt-BR")
    other = watch(octx.new_page())
    signup(other, "Outro Usuario", "outro@teste.com")
    other.wait_for_url("**/conta/assinatura")
    r = other.request.get(BASE + f"/api/oficina/os/{order_id}/pdf")
    check("outra conta não baixa o PDF da OS (404)", r.status == 404)
    r = other.request.get(BASE + "/api/oficina/relatorios")
    check("outra conta não exporta relatório de oficina (404)", r.status == 404)

    # ------------------------------------------------------------------ 5. Dados pessoais: exportar e excluir conta
    other.goto(BASE + "/garagem/novo", wait_until="networkidle")
    other.fill("input[name=make]", "Fiat"); other.fill("input[name=model]", "Strada"); other.fill("input[name=year]", "2020")
    other.select_option("select[name=fuel]", "flex"); other.fill("input[name=mileage]", "40000")
    other.click("button[type=submit]:not([aria-label])")
    other.wait_for_url(re.compile(r".*/garagem/[0-9a-f-]{36}$"))
    r = other.request.get(BASE + "/api/conta/exportar")
    data = json.loads(r.body())
    check("exportação de dados em JSON", r.status == 200 and data["account"]["email"] == "outro@teste.com" and data["vehicles"][0]["model"] == "Strada")
    oid = sql("select id from auth.users where email='outro@teste.com'")
    other.goto(BASE + "/conta", wait_until="networkidle")
    other.click("button:has-text('Excluir minha conta')")
    other.fill("input[name=confirm]", "errado")
    other.click("button:has-text('Excluir definitivamente')")
    other.wait_for_selector("[data-alert=error]")
    check("exclusão exige a palavra de confirmação", sql(f"select count(*) from auth.users where id='{oid}'") == "1")
    other.fill("input[name=confirm]", "EXCLUIR")
    other.click("button:has-text('Excluir definitivamente')")
    other.wait_for_url(re.compile(r".*/\?conta=excluida$"))
    check("conta e dados excluídos", sql(f"select count(*) from auth.users where id='{oid}'") == "0" and sql(f"select count(*) from vehicles where user_id='{oid}'") == "0")
    login(other, "outro@teste.com")
    other.wait_for_selector("[data-alert=error]")
    check("conta excluída não entra mais", "/entrar" in other.url)

    # Página não encontrada
    resp = pg.goto(BASE + "/pagina-que-nao-existe", wait_until="networkidle")
    check("página 404 com a identidade do TORQ AI", resp.status == 404 and "Página não encontrada" in main_text(pg))
    resp = pg.goto(BASE + "/oficina/os/00000000-0000-4000-8000-000000000000", wait_until="networkidle")
    check("OS inexistente mostra 404", resp.status == 404)

    # ------------------------------------------------------------------ 6. Celular
    mctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True, locale="pt-BR",
                         storage_state=ctx.storage_state())
    m = watch(mctx.new_page())
    m.goto(BASE + "/painel", wait_until="networkidle")
    check("celular: navegação inferior com 5 itens (inclui Oficina)", m.locator("nav[aria-label=Aplicativo].fixed a").count() == 5)
    for path, name in [("/oficina", "oficina-painel"), (f"/oficina/os/{order_id}", "oficina-os"), ("/oficina/agenda", "oficina-agenda"), ("/oficina/relatorios", "oficina-relatorios"), ("/conta/assinatura", "assinatura"), ("/conta", "conta")]:
        m.goto(BASE + path, wait_until="networkidle")
        overflow = m.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1")
        check(f"celular: {path} sem rolagem horizontal", not overflow)
        m.screenshot(path=f"{SHOTS}/mobile-{name}.png", full_page=True)
    mv = watch(b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True, locale="pt-BR").new_page())
    for path, name in [("/", "home"), ("/termos", "termos"), ("/contato", "contato")]:
        mv.goto(BASE + path, wait_until="networkidle")
        check(f"celular: {path} sem rolagem horizontal", not mv.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1"))
        mv.screenshot(path=f"{SHOTS}/mobile-{name}.png", full_page=False)
    amctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True, locale="pt-BR", storage_state=actx.storage_state())
    am = watch(amctx.new_page())
    am.goto(BASE + "/admin", wait_until="networkidle")
    am.screenshot(path=f"{SHOTS}/mobile-admin.png", full_page=True)
    check("celular: /admin sem rolagem horizontal", not am.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1"))

    # Espanhol
    ectx = b.new_context(viewport={"width": 1366, "height": 860}, locale="es-PY", storage_state=ctx.storage_state())
    ectx.add_cookies([{"name": "torq_locale", "value": "es", "url": BASE}])
    e = watch(ectx.new_page())
    e.goto(BASE + f"/oficina/os/{order_id}", wait_until="networkidle")
    check("oficina em espanhol", "Orden de servicio" in main_text(e) or "OS n" in main_text(e) and "Taller" in main_text(e))
    e.goto(BASE + "/privacidade", wait_until="networkidle")
    check("política de privacidade em espanhol", "Política de privacidad" in e.inner_text("h1"))

    check("nenhum bloqueio da CSP no navegador", not csp_errors, "; ".join(csp_errors[:3]))
    check("nenhum erro de JavaScript nas páginas", not page_errors, "; ".join(page_errors[:3]))
    b.close()

ok = sum(1 for _, c in results if c)
print(f"\n{ok}/{len(results)} testes passaram")
