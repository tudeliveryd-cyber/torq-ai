# Painel Araújo Tech: bloqueio e liberação chegam de verdade a Agenda, Caixa, Meu Púlpito e Igrejas.
# Comercial bloqueia → licença na Central (Firestore simulado) fica suspensa → a página do sistema mostra a tela de suspenso
# com o logo do próprio sistema; pagou → liberado → a tela some.
# Páginas: Agenda e Caixa são as páginas reais (repos araujotech e Caj-Entrega); no Meu Púlpito a licença é conferida depois
# do login, então o teste abre uma página com o licenca.js real do app e a conta do cliente (sem login simulado).
# Repos ao lado: /home/user/araujotech, /home/user/caj-entrega, /home/user/meu-pulpito (ou as variáveis ARAUJO, CAIXA, PULPITO).
# O servidor precisa rodar com FIREBASE_SERVICE_ACCOUNT (chave de teste), CENTRAL_API_BASE=http://localhost:54600 e CENTRAL_API_TEST=1.
import subprocess, sys, json, hashlib, datetime, urllib.request, threading, struct, zlib, os, re, tempfile, urllib.parse
from http.server import BaseHTTPRequestHandler, HTTPServer
from playwright.sync_api import sync_playwright
BASE = "http://localhost:3100"
def sql(q):
    r = subprocess.run(["psql", "-h", "/tmp", "-p", "5499", "-U", "postgres", "-X", "-q", "-t", "-A", "-d", "e2e", "-c", q], capture_output=True, text=True)
    if r.returncode: print("SQL ERR", r.stderr)
    return r.stdout.strip()
res = []
def record(n, ok, info=""):
    res.append(ok); print(("PASS " if ok else "FAIL ") + n + ("" if ok else f"  [{str(info)[:500]}]"))

# ---------- Firebase simulado (Firestore REST, token e Identity Toolkit) ----------
DB = {}; VER = {}; AUTH = []
def fs(v):
    if v is None: return {"nullValue": None}
    if isinstance(v, bool): return {"booleanValue": v}
    if isinstance(v, int): return {"integerValue": str(v)}
    if isinstance(v, str): return {"stringValue": v}
    if isinstance(v, list): return {"arrayValue": {"values": [fs(x) for x in v]} if v else {}}
    if isinstance(v, dict): return {"mapValue": {"fields": {k: fs(x) for k, x in v.items()}}}
def un(v):
    if "stringValue" in v: return v["stringValue"]
    if "integerValue" in v: return int(v["integerValue"])
    if "doubleValue" in v: return v["doubleValue"]
    if "booleanValue" in v: return v["booleanValue"]
    if "nullValue" in v: return None
    if "arrayValue" in v: return [un(x) for x in v["arrayValue"].get("values", [])]
    if "mapValue" in v: return {k: un(x) for k, x in v["mapValue"].get("fields", {}).items()}
def doc(p): return {k: un(v) for k, v in DB[p].items()} if p in DB else None
def reset_fb():
    DB.clear(); VER.clear(); AUTH.clear()
    DB["platform/config"] = {"plans": fs([{"id": "basico", "n": "Básico", "sys": "catalogo", "price": 150000}, {"id": "gp", "n": "Presencia", "sys": "guia", "price": 200000},
                                          {"id": "gr", "n": "Recomendado", "sys": "guia", "price": 400000}, {"id": "gpo", "n": "Portada", "sys": "guia", "price": 750000}, {"id": "ag", "n": "Agenda", "sys": "agenda", "price": 150000}])}
    DB["platform/sitio"] = {"gdir": fs([{"id": "d1", "n": "Outro negócio", "pr": True}]), "gads": fs([]),
                            "gcat": fs({"neg": [{"k": "food", "n": {"es": "Comida y bebidas", "pt": "Comida e bebidas"}, "ic": "", "kw": "", "tabs": [{"k": "pizza", "n": {"es": "Pizzerías", "pt": "Pizzarias"}}]},
                                                {"k": "serv", "n": {"es": "Servicios", "pt": "Serviços e outros"}, "ic": "", "kw": "", "tabs": []}]})}
    DB["billing/pizzabella"] = {"name": fs("Pizza Bella")}
class FB(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def send(self, code, obj):
        d = json.dumps(obj).encode(); self.send_response(code); self.send_header("content-type", "application/json"); self.end_headers(); self.wfile.write(d)
    def path_parts(self):
        u = urllib.parse.urlparse(self.path); q = urllib.parse.parse_qs(u.query)
        rest = urllib.parse.unquote(u.path.split("/documents/")[1]) if "/documents/" in u.path else ""
        return u, q, rest
    def do_GET(self):
        u, q, rest = self.path_parts()
        if rest in ("billing", "licencias", "shops"):
            docs = [{"name": f"projects/teste/databases/(default)/documents/{k}", "fields": v} for k, v in DB.items() if k.startswith(rest + "/") and k.count("/") == 1]
            return self.send(200, {"documents": docs})
        if rest in DB: return self.send(200, {"fields": DB[rest], "updateTime": f"t{VER.get(rest, 0)}"})
        return self.send(404, {})
    def do_POST(self):
        b = self.rfile.read(int(self.headers.get("content-length", 0)))
        if self.path.startswith("/oauth2"): return self.send(200, {"access_token": "tok", "expires_in": 3600})
        if self.path.startswith("/identitytoolkit"):
            AUTH.append(json.loads(b)); return self.send(200, {"localId": f"uid{len(AUTH)}"})
        return self.send(404, {})
    def do_PATCH(self):
        u, q, rest = self.path_parts()
        body = json.loads(self.rfile.read(int(self.headers.get("content-length", 0))))
        if q.get("currentDocument.exists") == ["false"] and rest in DB: return self.send(409, {})
        if "currentDocument.updateTime" in q and q["currentDocument.updateTime"][0] != f"t{VER.get(rest, 0)}": return self.send(400, {})
        mask = q.get("updateMask.fieldPaths")
        cur = dict(DB.get(rest, {}))
        if mask:
            for k in mask:
                if k in body["fields"]: cur[k] = body["fields"][k]
                else: cur.pop(k, None)
        else: cur = body["fields"] if rest not in DB or not mask else cur
        DB[rest] = cur; VER[rest] = VER.get(rest, 0) + 1
        return self.send(200, {"fields": cur})
srv = HTTPServer(("localhost", 54600), FB); threading.Thread(target=srv.serve_forever, daemon=True).start()


ARAUJO = os.environ.get("ARAUJO", "/home/user/araujotech"); CAIXA = os.environ.get("CAIXA", "/home/user/caj-entrega"); PULPITO = os.environ.get("PULPITO", "/home/user/meu-pulpito")
LIC_JS = open(f"{ARAUJO}/araujo-tech-site/licencia.js").read()
TODAY = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=3)).date()
mpkey = lambda e: "mp-" + hashlib.sha256(e.strip().lower().encode()).hexdigest()[:24]
SHOTS = "/mnt/project-files/comercial/sistemas"; os.makedirs(SHOTS, exist_ok=True)

sql("truncate auth.users cascade"); sql("truncate sales_clients cascade"); sql("truncate sales_reps cascade"); sql("delete from sales_products")
sql("update sales_config set auto_block=false")
adm = sql("insert into auth.users (email, raw_user_meta_data, encrypted_password) values ('dono@p48.test', '{\"full_name\":\"Jean Dono\"}', 'senhaforte123') returning id").splitlines()[0]
sql(f"insert into admins(user_id) values ('{adm}')")
reset_fb()
DB["platform/config"]["plans"] = fs([{"id": "ag", "n": "Agenda", "sys": "agenda", "price": 150000}, {"id": "mp", "n": "Premium", "sys": "pulpito", "price": 60000},
                                     {"id": "ig", "n": "Premium Igreja", "sys": "iglesia", "price": 120000}, {"id": "cx", "n": "Caixa", "sys": "caja", "price": 200000},
                                     {"id": "gp", "n": "Presencia", "sys": "guia", "price": 200000}, {"id": "gr", "n": "Recomendado", "sys": "guia", "price": 400000}])
# Caixa: a instalação da Tú Delivery e um cliente antigo do Púlpito sem conta ligada (cadastrados na Central)
DB["billing/caja-tu-delivery"] = {"sys": fs("caja"), "name": fs("Tú Delivery"), "plan": fs("cx"), "status": fs("ativo"), "due": fs(TODAY.isoformat())}
# Guía: cliente pago cadastrado na Central (com cobrança) e ficha paga do Registro rápido (só a ficha)
DB["billing/guia-loja-central"] = {"sys": fs("guia"), "name": fs("Loja Central"), "plan": fs("gr"), "status": fs("ativo"), "due": fs(TODAY.isoformat())}
DB["platform/sitio"]["gdir"] = fs([{"id": "d1", "n": "Outro negócio", "on": True}, {"id": "lc1", "n": "Loja Central", "rc": True, "pr": True, "on": True},
                                   {"id": "rq1", "n": "Ficha Rapida Paga", "pr": True, "on": True, "wa": "0981 000 111"}])
DB["billing/pulpito-antigo"] = {"sys": fs("pulpito"), "name": fs("Pastor Antigo"), "plan": fs("mp"), "status": fs("ativo"), "due": fs(TODAY.isoformat())}

def fwd(route):
    """Pedidos do navegador ao Firestore vão para o Firestore simulado."""
    u = route.request.url.replace("https://firestore.googleapis.com", "http://localhost:54600")
    try:
        with urllib.request.urlopen(u) as r: route.fulfill(status=r.status, body=r.read(), content_type="application/json")
    except urllib.error.HTTPError as e: route.fulfill(status=e.code, body=e.read() or b"{}", content_type="application/json")
def harness_pulpito(email):
    return f"""<!doctype html><html><head><meta charset=utf-8><meta name=viewport content="width=device-width"><link rel="apple-touch-icon" href="/app/apple-touch-icon.png">
<title>Meu Púlpito</title></head><body><h1>Meu Púlpito</h1><script>{open(f"{PULPITO}/app/licenca.js").read()}</script>
<script>mpLicStart({{email:{json.dumps(email)}}}).then(function(k){{window.__k=k}})</script></body></html>"""
def static(base):
    def h(route):
        path = urllib.parse.urlparse(route.request.url).path
        f = os.path.join(base, path.lstrip("/"))
        if os.path.isdir(f): f = os.path.join(f, "index.html")
        if not os.path.isfile(f): return route.fulfill(status=404, body="")
        ct = "text/html" if f.endswith(".html") else "image/png" if f.endswith(".png") else "application/javascript" if f.endswith(".js") else "application/octet-stream"
        route.fulfill(body=open(f, "rb").read(), content_type=ct)
    return h

def login(pg):
    pg.goto(BASE + "/entrar", wait_until="networkidle"); pg.fill("input[name=email]", "dono@p48.test"); pg.fill("input[name=password]", "senhaforte123"); pg.click("button[type=submit]:not([aria-label])"); pg.wait_for_timeout(3000)
def crow(pg, name): return pg.locator("[data-testid=client-row]", has_text=name)
def make_late(name):
    late = TODAY - datetime.timedelta(days=8); start = TODAY - datetime.timedelta(days=45)
    sql(f"update sales_clients set start_date='{start}', first_due='{late}', due_day={late.day}, first_extra=0, amount=greatest(amount,1), needs_review=false, trial_until=null where business_name='{name}'")
    sql(f"delete from sales_client_payments where client_id=(select id from sales_clients where business_name='{name}')")
def create(pg, system, name, extra=None):
    pg.goto(BASE + "/comercial/clientes", wait_until="networkidle"); pg.click("[data-testid=access-open]"); pg.select_option("[data-testid=access-system]", system)
    pg.fill("[data-testid=access-business]", name); pg.fill("[data-testid=access-phone]", "0981 444 555")
    if extra: extra()
    pg.click("[data-testid=access-submit]"); pg.wait_for_selector("[data-testid=access-ok], [data-alert=error]", timeout=30000)
    return pg.inner_text("[data-testid=access-ok]") if pg.locator("[data-testid=access-ok]").count() else "ERRO: " + pg.inner_text("[data-alert=error]")

TABLE = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/opt/pw-browsers/chromium-1243/chrome-linux64/chrome", args=["--no-sandbox"])
    pg = b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    login(pg)

    # ---- Criar acesso: Púlpito e Igrejas pedem a conta do app ----
    pg.goto(BASE + "/comercial/clientes", wait_until="networkidle"); pg.click("[data-testid=access-open]"); pg.select_option("[data-testid=access-system]", "pulpito")
    record("Criar acesso do Púlpito pede o e-mail da conta no app", pg.locator("[data-testid=access-acct]").count() == 1)
    t = create(pg, "pulpito", "Pastor Novo", lambda: pg.fill("[data-testid=access-acct]", "Pastor.Novo@Exemplo.com"))
    bp = [doc(k) for k in DB if k.startswith("billing/pulpito-pastor-novo")]
    record("Púlpito: cadastro na Central com a licença da conta (sem o e-mail)", len(bp) == 1 and bp[0].get("lic") == mpkey("pastor.novo@exemplo.com") and "exemplo.com" not in json.dumps(doc("licencias/" + mpkey("pastor.novo@exemplo.com")) or {}), [t, bp])
    record("Púlpito: licença ativa e cliente ligado no Painel", (doc("licencias/" + mpkey("pastor.novo@exemplo.com")) or {}).get("status") == "activo" and sql("select link_ref from sales_clients where business_name='Pastor Novo'") == mpkey("pastor.novo@exemplo.com"))
    t = create(pg, "igreja", "Igreja Central Teste", lambda: pg.fill("[data-testid=access-acct]", "igreja@exemplo.com"))
    record("Igrejas: cadastro e licença da conta", (doc("licencias/" + mpkey("igreja@exemplo.com")) or {}).get("sys") == "iglesia", t)
    t = create(pg, "pulpito", "Pastor Repetido", lambda: pg.fill("[data-testid=access-acct]", "pastor.novo@exemplo.com"))
    record("Púlpito: a mesma conta não liga a dois clientes", t.startswith("ERRO") and "já está ligada" in t, t)
    t = create(pg, "agenda", "Salao Teste")
    record("Agenda: criada com a licença do endereço", (doc("licencias/salao-teste") or {}).get("status") == "activo", t)

    # ---- Clientes que já estavam na Central: Caixa da Tú Delivery e Púlpito antigo ----
    pg.goto(BASE + "/comercial/clientes", wait_until="networkidle"); pg.click("[data-testid=client-sync-now]"); pg.wait_for_timeout(4000)
    sql("update sales_clients set needs_review=false, amount=200000 where external_id in ('caja-tu-delivery','pulpito-antigo')")
    pg.goto(BASE + "/comercial/clientes", wait_until="networkidle")
    r = crow(pg, "Pastor Antigo")
    record("Púlpito antigo: aviso de que falta ligar a conta", r.locator("[data-testid=client-pulpito-link]").count() == 1, r.inner_text()[:300] if r.count() else "sem cliente")
    r.locator("summary", has_text="Editar e histórico").count()
    r.locator("[data-testid=pulpito-acct]").fill("antigo@exemplo.com"); r.locator("[data-testid=client-pulpito-link] button[type=submit]").click(); pg.wait_for_timeout(3000)
    record("Púlpito antigo: conta ligada (cadastro com lic, licença criada)", doc("billing/pulpito-antigo").get("lic") == mpkey("antigo@exemplo.com") and (doc("licencias/" + mpkey("antigo@exemplo.com")) or {}).get("status") == "activo")
    pg.goto(BASE + "/comercial/clientes", wait_until="networkidle")
    record("Púlpito antigo: aparece como ligado", crow(pg, "Pastor Antigo").locator("[data-testid=client-pulpito-ok]").count() == 1)
    pg.click("[data-testid=client-sync-now]"); pg.wait_for_timeout(3000)
    record("Buscar de novo não desfaz a ligação", sql("select link_ref from sales_clients where external_id='pulpito-antigo'") == mpkey("antigo@exemplo.com"))

    # ---- Guía: clientes pagos cadastrados pela Central ----
    gq = sql("select business_name||'|'||external_id||'|'||coalesce(link_ref,'')||'|'||amount from sales_clients where source='guia' order by business_name")
    record("Guía: cliente da Central (com cobrança) e ficha paga do Registro rápido entram no Painel", gq == "Ficha Rapida Paga|gdir-rq1|rq1|200000\nLoja Central|guia-loja-central||400000", gq)
    pg.goto(BASE + "/comercial/clientes", wait_until="networkidle")
    tabs = pg.inner_text("[data-testid=client-sys-tabs]")
    record("Abas fixas: Caixa e Igrejas também", "Caixa" in tabs and "igrejas" in tabs.lower(), tabs)
    def gon(i): return [x for x in doc("platform/sitio")["gdir"] if x["id"] == i][0]
    for name, eid in [("Loja Central", "lc1"), ("Ficha Rapida Paga", "rq1")]:
        make_late(name)
        pg.goto(BASE + "/comercial/clientes", wait_until="networkidle")
        r = crow(pg, name)
        if r.locator("[data-testid=client-block]").count(): r.locator("[data-testid=client-block]").click(); pg.wait_for_timeout(3500)
        off = gon(eid)
        pg.goto(BASE + "/comercial/clientes", wait_until="networkidle")
        r = crow(pg, name)
        if r.locator("[data-testid=client-pay]").count(): r.locator("[data-testid=client-pay]").first.click(); pg.wait_for_timeout(3500)
        back = gon(eid)
        ok_b = off.get("on") is False and off.get("cmOff") is True
        ok_l = back.get("on") is True and not back.get("cmOff")
        record(f"Guía ({name}): bloquear tira a ficha da Guía", ok_b, off)
        record(f"Guía ({name}): pagar devolve a ficha", ok_l, back)
        TABLE.append((f"Guía ({'cadastro da Central' if eid == 'lc1' else 'Registro rápido'})", ok_b, ok_l, "ficha some da Guía"))

    # ---- Bloqueio e liberação em cada sistema ----
    SYS = [
        ("Agenda", "Salao Teste", "https://salao-teste.araujotechsistemas.com/gestion.html", "salao-teste"),
        ("Caixa", "Tú Delivery", "https://caja.tudelivery.test/", "tu-delivery"),
        ("Meu Púlpito", "Pastor Novo", "https://meupulpito.test/conta-novo", mpkey("pastor.novo@exemplo.com")),
        ("Meu Púlpito (cliente antigo)", "Pastor Antigo", "https://meupulpito.test/conta-antigo", mpkey("antigo@exemplo.com")),
        ("Igrejas", "Igreja Central Teste", "https://meupulpito.test/conta-igreja", mpkey("igreja@exemplo.com")),
    ]
    EMAIL = {"conta-novo": "pastor.novo@exemplo.com", "conta-antigo": "antigo@exemplo.com", "conta-igreja": "igreja@exemplo.com"}
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    ctx.route("https://firestore.googleapis.com/**", fwd)
    ctx.route("https://araujotechsistemas.com/licencia.js", lambda r: r.fulfill(body=LIC_JS, content_type="application/javascript"))
    ctx.route("https://salao-teste.araujotechsistemas.com/**", lambda r: static(ARAUJO)(r) if urllib.parse.urlparse(r.request.url).path.startswith("/agenda/") else static(f"{ARAUJO}/agenda")(r))
    ctx.route("https://caja.tudelivery.test/**", static(CAIXA))
    def pul(route):
        path = urllib.parse.urlparse(route.request.url).path
        if path.startswith("/app/"): return static(PULPITO)(route)
        route.fulfill(body=harness_pulpito(EMAIL[path.strip("/")]), content_type="text/html")
    ctx.route("https://meupulpito.test/**", pul)
    def app_state(url, shot=None):
        v = ctx.new_page(); v.goto(url, wait_until="load")
        try: v.wait_for_selector("#atlic", timeout=6000)
        except Exception: pass
        on = v.locator("#atlic").count() == 1 and v.locator("#atlic").is_visible()
        txt = v.inner_text("#atlic") if on else ""
        img = v.locator("#atlic img").get_attribute("src") if on and v.locator("#atlic img").count() else ""
        if shot: v.screenshot(path=shot)
        v.close(); return on, txt, img
    for label, name, url, key in SYS:
        on0, _, _ = app_state(url)
        make_late(name)
        pg.goto(BASE + "/comercial/clientes", wait_until="networkidle")
        r = crow(pg, name); st = r.get_attribute("data-stage") if r.count() else None
        if r.count() and r.locator("[data-testid=client-block]").count(): r.locator("[data-testid=client-block]").click(); pg.wait_for_timeout(3500)
        lic_b = (doc(f"licencias/{key}") or {}).get("status")
        on1, txt1, img1 = app_state(url, f"{SHOTS}/{key[:14]}-suspenso.png")
        pg.goto(BASE + "/comercial/clientes", wait_until="networkidle")
        r = crow(pg, name)
        if r.locator("[data-testid=client-pay]").count(): r.locator("[data-testid=client-pay]").first.click(); pg.wait_for_timeout(3500)
        lic_l = (doc(f"licencias/{key}") or {}).get("status")
        on2, _, _ = app_state(url)
        sysname = {"Agenda": "Agenda", "Caixa": "Caixa de Entregas", "Igrejas": "Igrejas"}.get(label, "Meu Púlpito")
        ok_b = (not on0) and st == "to_block" and lic_b == "suspenso" and on1 and sysname in txt1 and bool(img1)
        ok_l = lic_l == "activo" and not on2 and sql(f"select blocked_at is null from sales_clients where business_name='{name}'") == "t"
        record(f"{label}: bloquear mostra a tela de suspenso com o logo do sistema", ok_b, [on0, st, lic_b, on1, txt1[:120], img1])
        record(f"{label}: pagar libera e a tela some", ok_l, [lic_l, on2])
        TABLE.append((label, ok_b, ok_l, img1))
    # ---- Falha de comunicação ----
    key = mpkey("pastor.novo@exemplo.com")
    make_late("Pastor Novo")
    srv.shutdown(); srv.server_close()  # Central fora do ar
    pg.goto(BASE + "/comercial/clientes", wait_until="networkidle")
    crow(pg, "Pastor Novo").locator("[data-testid=client-block]").click(); pg.wait_for_timeout(4000)
    st = sql("select (blocked_at is not null)::text||'|'||coalesce(sync_state,'') from sales_clients where business_name='Pastor Novo'")
    record("Central fora do ar: o Painel bloqueia e marca que não chegou ao sistema", st == "true|error" and (doc(f"licencias/{key}") or {}).get("status") == "activo", st)
    srv = HTTPServer(("localhost", 54600), FB); threading.Thread(target=srv.serve_forever, daemon=True).start()  # voltou
    req = urllib.request.Request(BASE + "/api/cron/comercial", headers={"authorization": "Bearer test-cron-secret"})
    with urllib.request.urlopen(req) as r: cr = json.loads(r.read())
    st = sql("select coalesce(sync_state,'') from sales_clients where business_name='Pastor Novo'")
    record("Rotina diária tenta de novo e o bloqueio chega ao Púlpito", (cr.get("retried") or {}).get("fixed", 0) >= 1 and st == "ok" and (doc(f"licencias/{key}") or {}).get("status") == "suspenso", [cr.get("retried"), st])
    on, _, _ = app_state("https://meupulpito.test/conta-novo")
    record("Púlpito mostra a tela depois da nova tentativa", on)
    # app sem internet: continua com a última situação que viu
    v = ctx.new_page(); v.route("https://firestore.googleapis.com/**", lambda r: r.abort()); v.goto("https://meupulpito.test/conta-novo", wait_until="load")
    try: v.wait_for_selector("#atlic", timeout=5000)
    except Exception: pass
    record("Sem comunicação com a Central, o app mantém a última situação (bloqueado)", v.locator("#atlic").count() == 1); v.close()
    b.close()
print("\nSistema | Bloqueio | Liberação | Logo")
for l, ob, ol, im in TABLE: print(f"{l} | {'ok' if ob else 'FALHOU'} | {'ok' if ol else 'FALHOU'} | {im}")
print(f"\n{sum(res)}/{len(res)} ok"); sys.exit(0 if all(res) else 1)
