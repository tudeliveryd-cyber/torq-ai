# Painel Araújo Tech: Criar acesso completo (Guía com fotos, categoria nova e link da bio; Vitrix com endereço e logo;
# TORQ com várias especialidades) e a parte da empresa na comissão.
# O servidor precisa rodar com FIREBASE_SERVICE_ACCOUNT (chave de teste), CENTRAL_API_BASE=http://localhost:54600 e CENTRAL_API_TEST=1.
import subprocess, json, threading, struct, zlib, os, re, tempfile, urllib.parse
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

def png(path, w, h, rgb):
    raw = b"".join(b"\x00" + bytes(rgb) * w for _ in range(h))
    def chunk(t, d): return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    open(path, "wb").write(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b""))
tmp = tempfile.mkdtemp()
IM = {n: os.path.join(tmp, f"{n}.png") for n in ["logo", "foto", "g1", "g2", "vlogo"]}
png(IM["logo"], 900, 900, (200, 30, 30)); png(IM["foto"], 2400, 1600, (30, 120, 200)); png(IM["g1"], 1600, 1200, (20, 160, 60)); png(IM["g2"], 1200, 1600, (220, 180, 20)); png(IM["vlogo"], 700, 700, (90, 20, 160))

# ---------- cobrança no fechamento (valor de 400.000, dia 10), calculada pela data de hoje em Assunção ----------
import datetime
TODAY = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=3)).date()
CALC = json.loads(subprocess.run(["npx", "tsx", "-e", f"import('./lib/closing.ts').then(m=>console.log(JSON.stringify(m.closingPlan('{TODAY.isoformat()}',10,400000))))"], capture_output=True, text=True).stdout.strip().splitlines()[-1])
fd = CALC["firstDue"]; prevm = (datetime.date.fromisoformat(fd[:8] + "01") - datetime.timedelta(days=1)).replace(day=1)
EXPECT_PAY = f"400000|{prevm.isoformat()}|{fd}|10|{CALC['extra']}"; EXPECT_V = 400000; EXPECT_DUE = fd
EXPECT_TXT = "Gs. " + f"{CALC['firstCharge']:,}".replace(",", ".")

# ---------- dados ----------
sql("truncate auth.users cascade"); sql("truncate sales_clients cascade"); sql("truncate sales_reps cascade"); sql("delete from sales_products")
sql("update sales_config set auto_block=false, commission_mode='recurring', commission_pct=10, commission_fixed=0")
def user(email, name):
    return sql(f"insert into auth.users (email, raw_user_meta_data, encrypted_password) values ('{email}', '{{\"full_name\":\"{name}\"}}', 'senhaforte123') returning id").splitlines()[0]
adm = user("adm@p39.test", "Jean Admin"); sql(f"insert into admins(user_id) values ('{adm}')")
reset_fb()

def login(pg, e):
    pg.goto(BASE + "/entrar", wait_until="networkidle"); pg.fill("input[name=email]", e); pg.fill("input[name=password]", "senhaforte123"); pg.click("button[type=submit]:not([aria-label])"); pg.wait_for_timeout(3000)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/opt/pw-browsers/chromium-1243/chrome-linux64/chrome", args=["--no-sandbox"])
    pg = b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    errs = []; pg.on("pageerror", lambda e: errs.append(pg.url + " " + str(e)[:80]))
    login(pg, "adm@p39.test")
    pg.goto(BASE + "/comercial/clientes"); pg.click("[data-testid=access-open]")

    # ---- Guía completa ----
    pg.select_option("[data-testid=access-system]", "guia")
    tipos = pg.inner_text("[role=radiogroup][aria-label='Tipo na Guía']")
    record("Guía: tipos Presença, Recomendado, Capa e Aliado com o preço, valor já preenchido", all(t in tipos for t in ["Presença", "Recomendado", "Capa (slider)", "Aliado Tu Delivery"]) and "400.000" in tipos and pg.input_value("[data-testid=access-amount]") == "200000", [tipos, pg.input_value("[data-testid=access-amount]")])
    pg.click("[data-testid=guia-tipo-rec]")
    record("Guía: trocar o plano troca o valor", pg.input_value("[data-testid=access-amount]") == "400000")
    pg.fill("[data-testid=access-business]", "Pizzaria Bella Centro"); pg.fill("input[name=owner]", "Ana"); pg.fill("[data-testid=access-phone]", "0982 111 222")
    pg.fill("[data-testid=guia-d]", "Pizzas e lanches")
    pg.select_option("[data-testid=access-guia-cat]", "food"); pg.select_option("[data-testid=guia-sub]", "pizza")
    pg.fill("[data-testid=guia-tel]", "0985 555 666"); pg.fill("[data-testid=guia-ig]", "@bellacentro")
    pg.fill("[data-testid=guia-ls]", "Bella Pizzas"); pg.fill("[data-testid=guia-wl]", "0981 777 888")
    pg.fill("[data-testid=guia-a]", "Av. Paraná 10"); pg.fill("[data-testid=guia-map]", "https://maps.app.goo.gl/abc")
    pg.fill("[data-testid=guia-day-1-a0]", "08:00"); pg.fill("[data-testid=guia-day-1-a1]", "12:00"); pg.fill("[data-testid=guia-day-1-b0]", "14:00"); pg.fill("[data-testid=guia-day-1-b1]", "18:00")
    pg.click("[data-testid=guia-copy-mon]")
    record("Guía: copiar o horário da segunda para os dias abertos", pg.input_value("[data-testid=guia-day-3-a0]") == "08:00" and pg.input_value("[data-testid=guia-day-0-a0]") == "")
    pg.select_option("[data-testid=billing-day]", "10")
    summ = pg.inner_text("[data-testid=billing-summary]")
    record("Fechamento: mostra a mensalidade de hoje e o valor do 1º vencimento", EXPECT_TXT in summ, [summ, EXPECT_TXT])
    pg.set_input_files("[data-testid=guia-logo-file]", IM["logo"]); pg.wait_for_selector("img[alt=logo]")
    pg.set_input_files("[data-testid=guia-photo-file]", IM["foto"]); pg.wait_for_selector("img[alt='foto do local']")
    pg.set_input_files("[data-testid=guia-gallery-file]", [IM["g1"], IM["g2"]]); pg.wait_for_selector("img[alt='foto 2']")
    pg.locator("[data-testid=access-form]").screenshot(path="/mnt/project-files/comercial/criar-guia-form.png")
    pg.click("[data-testid=access-submit]"); pg.wait_for_selector("[data-testid=access-ok]", timeout=30000)
    gd = doc("platform/sitio")["gdir"]; e = gd[-1]
    record("Guía: ficha publicada com todos os dados", [e["n"], e["g"], e["sub"], e["d"], e["tel"], e["ig"], e["ls"], e["wl"], e["a"], e["map"], e["pr"], e["rc"], e["po"], e["on"]] ==
           ["Pizzaria Bella Centro", "food", "pizza", "Pizzas e lanches", "0985 555 666", "bellacentro", "Bella Pizzas", "0981 777 888", "Av. Paraná 10", "https://maps.app.goo.gl/abc", True, True, False, True], e)
    record("Guía: horário (segunda copiada, domingo fechado)", e["dy"][1]["a"] == ["08:00", "12:00"] and e["dy"][4]["b"] == ["14:00", "18:00"] and e["dy"][0]["on"] is False, e["dy"])
    gimg = {k: v for k, v in DB.items() if k.startswith("platform/sitio/gimg/")}
    record("Guía: logo e foto pequenos na ficha, grandes à parte (logo, capa e 2 da galeria)",
           e["lg"].startswith("data:image/jpeg") and e["ph"].startswith("data:image/jpeg") and e["lgh"].startswith("gimg:lh") and e["phh"].startswith("gimg:pc") and len(e["gl"]) == 2 and len(gimg) == 4, [e["lgh"], e["phh"], e["gl"], list(gimg)])
    big = un(DB["platform/sitio/gimg/" + e["phh"].split(":")[1]]["d"])
    record("Guía: capa em boa resolução e dentro do limite", big.startswith("data:image/jpeg;base64,") and len(big) < 900000, len(big))
    txt = pg.inner_text("[data-testid=access-link-result]")
    record("Guía: link da bio do Instagram com o nome escolhido", "guiadesantarita.com/l/bella-pizzas" in txt, txt)
    wa = pg.get_attribute("[data-testid=access-wa]", "href")
    record("Guía: mensagem pronta para o WhatsApp do cliente", "bella-pizzas" in urllib.parse.unquote(wa) and "595982111222" in wa, wa)
    bill = [doc(k) for k in DB if k.startswith("billing/guia-")]
    record("Guía: cobrança na Central com o plano Recomendado e o valor", len(bill) == 1 and bill[0]["plan"] == "gr" and bill[0]["lockPrice"] == 400000, bill)
    row = sql("select plan||'|'||amount||'|'||coalesce(link_ref,'') from sales_clients where business_name='Pizzaria Bella Centro'")
    pay = sql("select p.amount||'|'||p.period||'|'||c.first_due||'|'||c.due_day||'|'||c.first_extra from sales_client_payments p join sales_clients c on c.id=p.client_id where c.business_name='Pizzaria Bella Centro'")
    record("Fechamento: mensalidade de hoje paga, 1º vencimento no dia escolhido com os dias a mais", pay == EXPECT_PAY, [pay, EXPECT_PAY])
    record("Fechamento: na Central sem dias grátis e com o pagamento", "trial" not in bill[0] and bill[0]["pays"][0]["v"] == EXPECT_V and bill[0]["due"] == EXPECT_DUE, bill[0])
    pg.goto(BASE + "/comercial/clientes")
    record("Fechamento: na lista aparece o valor do 1º vencimento", EXPECT_TXT in pg.inner_text("body"), EXPECT_TXT)
    pg.goto(BASE + "/comercial/clientes")
    record("Guía: cliente no painel, ligado à ficha", row == f"Recomendado|400000|{e['id']}", row)

    # Nova categoria
    pg.goto(BASE + "/comercial/clientes"); pg.click("[data-testid=access-open]")
    pg.select_option("[data-testid=access-system]", "guia")
    pg.fill("[data-testid=access-business]", "Hotel Sol"); pg.select_option("[data-testid=access-guia-cat]", "__new"); pg.fill("[data-testid=guia-newcat]", "Hotéis")
    pg.click("[data-testid=guia-hm-24]")
    pg.click("[data-testid=access-submit]"); pg.wait_for_selector("[data-testid=access-ok]", timeout=30000)
    s = doc("platform/sitio"); hk = [c for c in s["gcat"]["neg"] if c["n"]["es"] == "Hotéis"]
    h = [x for x in s["gdir"] if x["n"] == "Hotel Sol"]
    record("Guía: categoria nova criada e ficha dentro dela, 24 horas", len(hk) == 1 and h and h[0]["g"] == hk[0]["k"] and h[0]["dy"][3]["a"] == ["00:00", "00:00"], [hk, h])
    # Aliado Tu Delivery: grátis, sem cobrança
    pg.goto(BASE + "/comercial/clientes"); pg.click("[data-testid=access-open]"); pg.select_option("[data-testid=access-system]", "guia")
    pg.click("[data-testid=guia-tipo-td]")
    record("Aliado: sem valor nem vencimento no formulário", pg.locator("[data-testid=access-amount]").count() == 0 and pg.locator("[data-testid=billing-start]").count() == 0)
    nb = len([k for k in DB if k.startswith("billing/")])
    pg.fill("[data-testid=access-business]", "Lomitería Aliada"); pg.select_option("[data-testid=access-guia-cat]", "food"); pg.fill("[data-testid=guia-ig]", "@aliada")
    pg.click("[data-testid=access-submit]"); pg.wait_for_selector("[data-testid=access-ok], [data-alert=error]", timeout=30000)
    a = [x for x in doc("platform/sitio")["gdir"] if x["n"] == "Lomitería Aliada"]
    cnt = sql("select count(*) from sales_clients where business_name='Lomitería Aliada'")
    record("Aliado: ficha na Guía com o selo, sem cobrança nem cliente na lista", a and a[0]["td"] is True and a[0]["pr"] is False and len([k for k in DB if k.startswith("billing/")]) == nb and cnt == "0", [a and {k: a[0][k] for k in ("td", "pr", "rc", "g")}, cnt, pg.inner_text("body")[:0]])
    record("Aliado: aviso fala que é grátis", "Aliado Tu Delivery" in pg.inner_text("[data-testid=access-ok]"))

    # Nome repetido
    pg.goto(BASE + "/comercial/clientes"); pg.click("[data-testid=access-open]"); pg.select_option("[data-testid=access-system]", "guia")
    pg.fill("[data-testid=access-business]", "Hotel  SOL"); pg.click("[data-testid=access-submit]")
    pg.wait_for_selector("[data-alert=error]", timeout=20000)
    al = pg.inner_text("[data-alert=error]")
    record("Guía: nome repetido avisa e não cria outro", "Já existe" in al and len([x for x in doc("platform/sitio")["gdir"] if x["n"].lower().replace(" ", "") == "hotelsol"]) == 1, [al, [x["n"] for x in doc("platform/sitio")["gdir"]]])

    # ---- Em teste (Agenda): fora da cobrança; ao terminar, cobra a 1ª hoje e a 2ª em 30 dias ----
    pg.goto(BASE + "/comercial/clientes"); pg.click("[data-testid=access-open]"); pg.select_option("[data-testid=access-system]", "agenda")
    pg.fill("[data-testid=access-business]", "Salão Teste"); pg.fill("[data-testid=access-phone]", "0981 444 555")
    pg.click("[data-testid=billing-mode-trial]"); pg.select_option("[data-testid=billing-trial-days]", "5")
    tend = (TODAY + datetime.timedelta(days=5)).isoformat()
    record("Teste: resumo mostra até quando", tend[8:10] + "/" + tend[5:7] in pg.inner_text("[data-testid=billing-trial-summary]"))
    pg.click("[data-testid=access-submit]"); pg.wait_for_selector("[data-testid=access-ok], [data-alert=error]", timeout=30000)
    tb = [doc(k) for k in DB if k.startswith("billing/agenda-")]
    record("Teste: na Central em teste, sem pagamento", len(tb) == 1 and tb[0].get("trial") == 5 and tb[0]["due"] == tend and not tb[0].get("pays"), tb)
    trow = sql("select coalesce(trial_until::text,'')||'|'||needs_review from sales_clients where business_name='Salão Teste'")
    record("Teste: no Painel em teste até o fim", trow == f"{tend}|false", trow)
    pg.goto(BASE + "/comercial/clientes?f=teste")
    row = pg.locator("[data-testid=client-row]", has_text="Salão Teste")
    record("Teste: aparece em Em teste, sem marcar pago nem link", row.get_attribute("data-stage") == "trial" and row.locator("[data-testid=client-pay]").count() == 0 and "Em teste até" in row.inner_text(), row.inner_text()[:200])
    record("Teste: fora dos lembretes", "Salão Teste" not in (pg.inner_text("[data-testid=client-remind]") if pg.locator("[data-testid=client-remind]").count() else ""))
    row.locator("[data-testid=trial-amount]").fill("180000"); row.locator("[data-testid=trial-paid]").fill("180000")
    row.locator("[data-testid=client-trial-end] button[type=submit]").click()
    pg.wait_for_function("() => !document.body.innerText.includes('Em teste até')", timeout=20000)
    def plus_month(d):
        y, m = (d.year + (d.month // 12), d.month % 12 + 1)
        import calendar
        return datetime.date(y, m, min(d.day, calendar.monthrange(y, m)[1]))
    nd = plus_month(TODAY).isoformat()
    t2 = sql("select coalesce(trial_until::text,'-')||'|'||amount||'|'||first_due||'|'||due_day from sales_clients where business_name='Salão Teste'")
    tp = sql(f"select p.amount||'|'||p.period from sales_client_payments p join sales_clients c on c.id=p.client_id where c.business_name='Salão Teste'")
    record("Fim do teste: 1ª mensalidade hoje e a 2ª em 30 dias", t2 == f"-|180000|{nd}|{int(nd[8:10])}" and tp == f"180000|{TODAY.isoformat()[:8]}01", [t2, tp])
    tb2 = doc([k for k in DB if k.startswith("billing/agenda-")][0])
    record("Fim do teste: na Central sem teste, com o pagamento e o vencimento", "trial" not in tb2 and "trialFrom" not in tb2 and tb2["due"] == nd and tb2["pays"][-1]["v"] == 180000 and tb2["lockPrice"] == 180000, tb2)

    # ---- Vitrix ----
    pg.goto(BASE + "/comercial/clientes"); pg.click("[data-testid=access-open]")
    pg.select_option("[data-testid=access-system]", "vitrix")
    pg.fill("[data-testid=access-business]", "Piscinas Sol"); pg.fill("[data-testid=access-phone]", "0982 000 000")
    pg.select_option("[data-testid=access-ramo]", "otro"); pg.fill("[data-testid=vitrix-segc]", "Venda de piscinas"); pg.fill("[data-testid=vitrix-cats]", "Piscinas, Químicos")
    pg.fill("[data-testid=vitrix-sub]", "pisol"); pg.fill("[data-testid=vitrix-ig]", "@pisol")
    pg.set_input_files("[data-testid=vitrix-logo-file]", IM["vlogo"]); pg.wait_for_selector("img[alt=logo]")
    pg.click("[data-testid=access-submit]"); pg.wait_for_selector("[data-testid=access-ok]", timeout=30000)
    sh = doc("shops/pisol"); cfg = json.loads(sh["cfg"]) if sh else {}
    record("Vitrix: catálogo no endereço escolhido, com logo, categorias e Instagram",
           sh and sh["mediaCount"] == 1 and cfg["store"]["logo"].startswith("m:") and [c["id"] for c in cfg["cats"]] == ["piscinas", "quimicos"] and cfg["store"]["instagram"] == "pisol" and doc("shops/pisol/media/p0") is not None and AUTH[-1]["email"] == "pisol@araujotechsistemas.com", sh)
    record("Vitrix: usuário e senha para mandar", "pisol" in pg.inner_text("[data-testid=access-ok]"))

    # ---- TORQ: várias especialidades ----
    pg.goto(BASE + "/comercial/clientes"); pg.click("[data-testid=access-open]")
    pg.select_option("[data-testid=access-system]", "torq")
    pg.fill("[data-testid=access-business]" if pg.locator("[data-testid=access-business]").count() else "input[name=business]", "Taller Duo")
    pg.fill("input[name=login]", "tallerduo"); pg.fill("input[name=password]", "senhaforte9")
    pg.check("[data-testid=torq-specialties] input[value=motos]"); pg.fill("input[name=legal_id]", "80012345-6"); pg.fill("input[name=address]", "Ruta 6 km 2")
    pg.click("[data-testid=billing-mode-free]"); pg.fill("[data-testid=billing-first-due]", "2099-01-10")
    pg.click("[data-testid=access-submit]"); pg.wait_for_selector("[data-testid=access-ok], [data-alert=error]", timeout=30000)
    w = sql("select array_to_string(specialties,',')||'|'||coalesce(legal_id,'')||'|'||coalesce(address,'') from workshops where name='Taller Duo'")
    record("TORQ: oficina com carros e motos, RUC e endereço", w == "carros,motos|80012345-6|Ruta 6 km 2", [w, pg.locator("[data-alert]").all_inner_texts()])

    # ---- Fichas pagas da Guía feitas pelo Registro rápido entram no Painel; abas por sistema ----
    cur = doc("platform/sitio")["gdir"]
    cur.append({"id": "cms01", "n": "Confiança MS", "pr": True, "rc": True, "wa": "595981000111"})
    DB["platform/sitio"]["gdir"] = fs(cur)
    pg.goto(BASE + "/comercial/clientes"); pg.click("[data-testid=client-sync-now]"); pg.wait_for_timeout(2500)
    cm = sql("select external_id||'|'||coalesce(link_ref,'')||'|'||amount||'|'||plan||'|'||needs_review from sales_clients where business_name='Confiança MS'")
    record("Guía: ficha paga do Registro rápido entra no Painel para confirmar", cm == "gdir-cms01|cms01|400000|Recomendado|true", cm)
    dup = sql("select count(*) from sales_clients where business_name in ('Pizzaria Bella Centro','Hotel Sol')")
    record("Guía: fichas que já têm cadastro de cobrança não duplicam", dup == "2", dup)
    pg.goto(BASE + "/comercial/clientes")
    tabs = pg.inner_text("[data-testid=client-sys-tabs]")
    record("Abas por sistema: Todos, Guía, Vitrix, TORQ", all(t in tabs for t in ["Todos", "Guía", "Vitrix", "TORQ"]), tabs)
    pg.locator("[data-testid=client-sys-tabs] a", has_text="Guía").first.click(); pg.wait_for_load_state("networkidle")
    names = pg.inner_text("[data-testid=client-list]")
    record("Aba Guía: só clientes da Guía", "Pizzaria Bella Centro" in names and "Salão Teste" not in names and "Oficina" not in names, names[:300])

    # ---- Comissão: parte da empresa ----
    rep = sql("insert into sales_reps(name, active) values ('Sócio', true) returning id").splitlines()[0]
    cid = sql(f"insert into sales_clients(business_name, amount, start_date, due_day, first_due, status, rep_id) values ('Cli Socio', 1000000, '2026-11-01', 5, '2026-11-05', 'active', '{rep}') returning id").splitlines()[0]
    sql(f"insert into sales_client_payments(client_id, period, amount, paid_at) values ('{cid}', date_trunc('month', now())::date, 1000000, now())")
    sql(f"insert into sales_commission_rules(rep_id, pct) values ('{rep}', 80)")
    pg.goto(BASE + "/comercial/resumo")
    row = pg.locator("[data-testid=resumo-com-row]").first
    record("Comissão: sócio com 80% e o resto para a empresa", "800.000" in row.inner_text() and "fica para a empresa Gs. 200.000" in row.inner_text(), row.inner_text())
    record("Comissão: total da empresa", "200.000" in pg.inner_text("[data-testid=resumo-com-company-total]"))
    pg.locator("[data-testid=resumo-commission]").screenshot(path="/mnt/project-files/comercial/comissao-empresa.png")
    record("Sem erros de JavaScript na tela", not errs, errs)
    b.close()
print(f"\n{sum(res)}/{len(res)} ok")
