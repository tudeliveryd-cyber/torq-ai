# Painel Araújo Tech: ciclo completo de um cliente pagante com vendedor.
# Criar acesso (Guía Capa) com vendedor → assinatura e cobrança no fechamento → comissão → histórico por mensalidade →
# atraso → bloqueio (ficha e banner da Capa saem da Guía) → link de pagamento (Pagopar simulado) → pago → liberado (tudo volta).
# Também: venda direta da empresa, aba Vendas do vendedor (só os dados dele), abas fixas e permissões de dono, sócio e vendedor.
# O servidor precisa rodar com FIREBASE_SERVICE_ACCOUNT (chave de teste), CENTRAL_API_BASE=http://localhost:54600, CENTRAL_API_TEST=1
# e PAGOPAR_PUBLIC_KEY=pub-test PAGOPAR_PRIVATE_KEY=priv-test PAGOPAR_API_URL=http://localhost:54500/api.
import subprocess, sys, json, hashlib, urllib.request, threading, struct, zlib, os, re, tempfile, urllib.parse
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


import datetime
TODAY = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=3)).date()
CALC = json.loads(subprocess.run(["npx", "tsx", "-e", f"import('./lib/closing.ts').then(m=>console.log(JSON.stringify(m.closingPlan('{TODAY.isoformat()}',10,750000))))"], capture_output=True, text=True).stdout.strip().splitlines()[-1])
gs = lambda v: "Gs. " + f"{v:,}".replace(",", ".")
sha1 = lambda s: hashlib.sha1(s.encode()).hexdigest()

# ---------- Pagopar simulado ----------
PP = {"orders": [], "paid": set()}
class PH(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        b = json.loads(self.rfile.read(int(self.headers["content-length"])))
        if self.path.endswith("iniciar-transaccion"):
            PP["orders"].append(b); out = {"respuesta": True, "resultado": [{"data": "hash" + str(len(PP["orders"])), "pedido": "1"}]}
        else:
            h = b["hash_pedido"]; out = {"respuesta": True, "resultado": [{"pagado": h in PP["paid"], "cancelado": False, "hash_pedido": h}]}
        d = json.dumps(out).encode(); self.send_response(200); self.send_header("content-type", "application/json"); self.end_headers(); self.wfile.write(d)
psrv = HTTPServer(("localhost", 54500), PH); threading.Thread(target=psrv.serve_forever, daemon=True).start()
def notify(h, monto):
    body = json.dumps({"resultado": [{"pagado": True, "hash_pedido": h, "token": sha1("priv-test" + h), "monto": f"{monto}.00"}], "respuesta": True}).encode()
    req = urllib.request.Request(BASE + "/api/pagopar", data=body, headers={"content-type": "application/json"}, method="POST")
    with urllib.request.urlopen(req) as r: return r.status

# ---------- dados ----------
sql("truncate auth.users cascade"); sql("truncate sales_clients cascade"); sql("truncate sales_reps cascade"); sql("delete from sales_products"); sql("delete from sales_commission_payouts")
sql("update sales_config set auto_block=false, commission_mode='recurring', commission_pct=10, commission_fixed=0")
def user(email, name):
    return sql(f"insert into auth.users (email, raw_user_meta_data, encrypted_password) values ('{email}', '{{\"full_name\":\"{name}\"}}', 'senhaforte123') returning id").splitlines()[0]
adm = user("dono@p47.test", "Jean Dono"); sql(f"insert into admins(user_id) values ('{adm}')")
soc = user("socio@p47.test", "Socio"); sql(f"insert into sales_staff(user_id, name) values ('{soc}','Sócio')")
marcos = sql("insert into sales_reps(name, active) values ('Marcos Sócio Vendedor', true) returning id").splitlines()[0]
lia = sql("insert into sales_reps(name, active) values ('Lia Vendedora', true) returning id").splitlines()[0]
sql(f"insert into sales_commission_rules(rep_id, pct) values ('{marcos}', 80)")
exp = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(days=30)).isoformat()
def token_for(rep):
    raw = os.urandom(24).hex()[:40]; sql(f"update sales_reps set token_hash='{hashlib.sha256(raw.encode()).hexdigest()}', token_expires_at='{exp}' where id='{rep}'"); return raw
tk_marcos, tk_lia = token_for(marcos), token_for(lia)
reset_fb()
cid = None

def login(pg, e):
    pg.goto(BASE + "/entrar", wait_until="networkidle"); pg.fill("input[name=email]", e); pg.fill("input[name=password]", "senhaforte123"); pg.click("button[type=submit]:not([aria-label])"); pg.wait_for_timeout(3000)
def crow(pg, name): return pg.locator("[data-testid=client-row]", has_text=name)
def ledger(pg, name):
    r = crow(pg, name); r.locator("summary", has_text="Editar e histórico").click()
    return [(x.get_attribute("data-status"), x.inner_text()) for x in r.locator("[data-testid=ledger-row]").all()]
SHOTS = "/mnt/project-files/comercial/ciclo"
os.makedirs(SHOTS, exist_ok=True)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/opt/pw-browsers/chromium-1243/chrome-linux64/chrome", args=["--no-sandbox"])
    pg = b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    errs = []; pg.on("pageerror", lambda e: errs.append(pg.url + " " + str(e)[:80]))
    login(pg, "dono@p47.test")

    # ---- 1. Abas fixas: todos os sistemas aparecem mesmo sem clientes ----
    pg.goto(BASE + "/comercial/clientes"); pg.click("[data-testid=client-sync-now]"); pg.wait_for_timeout(4000)
    pg.goto(BASE + "/comercial/clientes", wait_until="networkidle")
    tabs = pg.inner_text("[data-testid=client-sys-tabs]") if pg.locator("[data-testid=client-sys-tabs]").count() else ""
    record("Abas fixas: Todos, Guía, Vitrix, TORQ, Agenda e Púlpito sem nenhum cliente", all(t.lower() in tabs.lower() for t in ["Todos", "Guía", "Vitrix", "TORQ", "Agenda", "Púlpito"]), tabs)

    # ---- 2. Criar cliente com vendedor (Guía Capa) ----
    pg.click("[data-testid=access-open]")
    opts = pg.locator("[data-testid=access-rep] option").all_inner_texts()
    record("Criar acesso: campo Vendedor com venda direta e os vendedores ativos", opts[:1] == ["Venda direta da empresa (sem vendedor)"] and "Marcos Sócio Vendedor" in opts and "Lia Vendedora" in opts, opts)
    pg.select_option("[data-testid=access-rep]", label="Marcos Sócio Vendedor")
    pg.select_option("[data-testid=access-system]", "guia"); pg.click("[data-testid=guia-tipo-port]")
    pg.fill("[data-testid=access-business]", "Pizzaria Capa Teste"); pg.fill("input[name=owner]", "Ana"); pg.fill("[data-testid=access-phone]", "0982 111 222")
    pg.select_option("[data-testid=access-guia-cat]", "food"); pg.fill("[data-testid=guia-ig]", "@capateste")
    pg.select_option("[data-testid=billing-day]", "10")
    pg.click("[data-testid=access-submit]"); pg.wait_for_selector("[data-testid=access-ok], [data-alert=error]", timeout=30000)
    e = [x for x in doc("platform/sitio")["gdir"] if x["n"] == "Pizzaria Capa Teste"]
    record("Criar: ficha na Guía publicada como Capa", len(e) == 1 and e[0]["po"] is True and e[0]["on"] is True, e and {k: e[0].get(k) for k in ("po", "rc", "on")})
    row = sql("select id||'|'||coalesce(rep_id::text,'')||'|'||amount||'|'||coalesce(first_due::text,'')||'|'||due_day from sales_clients where business_name='Pizzaria Capa Teste'").split("|")
    cid = row[0]
    record("Vincular vendedor: cliente gravado com o Marcos", row[1] == marcos, row)
    record("Assinatura: 750.000 por mês, vence todo dia 10, 1º vencimento no dia escolhido", row[2:] == ["750000", CALC["firstDue"], "10"], [row, CALC])
    pays = sql(f"select period||'|'||amount from sales_client_payments where client_id='{cid}'")
    record("Cobrança no fechamento: a mensalidade de hoje fica paga", pays.endswith("|750000") and pays.count("|") == 1, pays)
    record("Sem duplicar: 1 cliente e 1 cobrança na Central", sql("select count(*) from sales_clients where business_name='Pizzaria Capa Teste'") == "1" and len([k for k in DB if k.startswith("billing/guia-")]) == 1)

    # Banner da Capa cadastrado na Central (Publicidade da Guía) e o banner de outro negócio
    s = doc("platform/sitio")
    DB["platform/sitio"]["gads"] = fs([{"id": "ad1", "t": "Pizzaria Capa Teste", "s": "2x1 todo dia", "u": "", "img": "x", "on": True},
                                      {"id": "ad2", "t": "Outro Anunciante", "s": "", "u": "", "img": "y", "on": True}])

    # ---- 3. Comissão e histórico ----
    pg.goto(BASE + "/comercial/clientes", wait_until="networkidle")
    since = crow(pg, "Pizzaria Capa Teste").locator("[data-testid=client-since]").inner_text()
    record("Lista: cliente desde hoje e o vendedor", "vendedor: Marcos Sócio Vendedor" in since, since)
    L = ledger(pg, "Pizzaria Capa Teste")
    record("Histórico: a mensalidade do fechamento paga, com 80% de comissão (Gs. 600.000)", any(st == "paid" and "750.000" in t and "600.000" in t for st, t in L), L)
    pend = [t for st, t in L if st == "pending"]
    record("Histórico: o próximo vencimento pendente, com o valor e a comissão a gerar", len(pend) == 1 and gs(CALC["firstCharge"]) in pend[0] and "a gerar" in pend[0], [L, CALC])
    crow(pg, "Pizzaria Capa Teste").screenshot(path=f"{SHOTS}/1-cliente-criado.png")

    # ---- 4. Venda direta da empresa (sem vendedor, sem comissão) ----
    pg.click("[data-testid=access-open]"); pg.select_option("[data-testid=access-system]", "guia"); pg.click("[data-testid=guia-tipo-pres]")
    pg.fill("[data-testid=access-business]", "Loja Direta"); pg.select_option("[data-testid=access-guia-cat]", "food"); pg.select_option("[data-testid=billing-day]", "10")
    pg.click("[data-testid=access-submit]"); pg.wait_for_selector("[data-testid=access-ok], [data-alert=error]", timeout=30000)
    record("Venda direta: cliente sem vendedor", sql("select coalesce(rep_id::text,'nulo') from sales_clients where business_name='Loja Direta'") == "nulo")

    # ---- 5. Atraso → bloqueio por inadimplência (tolerância de 5 dias) ----
    late = TODAY - datetime.timedelta(days=8); start = TODAY - datetime.timedelta(days=45)
    sql(f"update sales_clients set start_date='{start}', first_due='{late}', due_day={late.day}, first_extra=0 where id='{cid}'")
    sql(f"update sales_client_payments set period='{start.replace(day=1)}' where client_id='{cid}'")
    pg.goto(BASE + "/comercial/clientes", wait_until="networkidle")
    r = crow(pg, "Pizzaria Capa Teste")
    record("Atraso de 8 dias passa a tolerância de 5: Para bloquear", r.get_attribute("data-stage") == "to_block" and "8 dia(s)" in r.inner_text(), [r.get_attribute("data-stage"), r.inner_text()[:300]])
    L = ledger(pg, "Pizzaria Capa Teste")
    record("Histórico: mês vencido aparece como Atrasado", any(st == "late" and "Atrasado" in t for st, t in L), L)
    r.locator("[data-testid=client-block]").click(); pg.wait_for_timeout(3500)
    s = doc("platform/sitio"); e = [x for x in s["gdir"] if x["n"] == "Pizzaria Capa Teste"][0]; ads = {a["id"]: a for a in s["gads"]}
    record("Bloquear: some da Guía (ficha fora)", e["on"] is False and e.get("cmOff") is True, e)
    record("Bloquear: banner da Capa sai do slider", ads["ad1"]["on"] is False and ads["ad1"].get("cmOff") is True, ads["ad1"])
    record("Bloquear: banner de outro negócio continua", ads["ad2"]["on"] is True and "cmOff" not in ads["ad2"], ads["ad2"])
    bill = [doc(k) for k in DB if k.startswith("billing/guia-") and doc(k).get("name") == "Pizzaria Capa Teste"]
    record("Bloquear: no Painel bloqueado e registrado no histórico", sql(f"select blocked_at is not null from sales_clients where id='{cid}'") == "t" and sql(f"select count(*) from sales_client_log where client_id='{cid}' and action='blocked'") == "1")
    pg.goto(BASE + "/comercial/clientes?f=bloqueados", wait_until="networkidle"); crow(pg, "Pizzaria Capa Teste").screenshot(path=f"{SHOTS}/2-bloqueado.png")

    # ---- 6. Gerar cobrança (link Pagopar) → pagamento → liberado ----
    pg.goto(BASE + "/comercial/clientes", wait_until="networkidle")
    r = crow(pg, "Pizzaria Capa Teste"); r.locator("[data-testid=paylink-open]").click()
    r.locator("input[name=doc]").fill("4247903"); r.locator("input[name=email]").fill("ana@capa.test"); r.locator("[data-testid=paylink-submit]").click(); pg.wait_for_timeout(3500)
    o = PP["orders"][-1] if PP["orders"] else {}
    ch = sql(f"select period||'|'||amount||'|'||status from sales_charges where client_id='{cid}'")
    record("Gerar cobrança: pedido no Pagopar com o valor do mês atrasado", o.get("monto_total") == 750000 and ch == f"{late.replace(day=1)}|750000|pending", [o.get("monto_total"), ch])
    record("Pagamento confirmado pelo Pagopar", notify("hash1", 750000) == 200 and sql(f"select count(*) from sales_client_payments where client_id='{cid}' and period='{late.replace(day=1)}'") == "1")
    s = doc("platform/sitio"); e = [x for x in s["gdir"] if x["n"] == "Pizzaria Capa Teste"][0]; ads = {a["id"]: a for a in s["gads"]}
    record("Liberar após pagamento: desbloqueado no Painel", sql(f"select blocked_at is null from sales_clients where id='{cid}'") == "t")
    record("Liberar: ficha volta para a Guía (com o destaque da Capa)", e["on"] is True and e.get("cmOff") is False and e["po"] is True, e)
    record("Liberar: banner da Capa volta para o slider", ads["ad1"]["on"] is True and ads["ad1"].get("cmOff") is False, ads["ad1"])
    acts = sql(f"select string_agg(action,',' order by id) from sales_client_log where client_id='{cid}'")
    record("Histórico de ações: bloqueado, pago, desbloqueado, liberado na Guía", all(a in acts for a in ["blocked", "paid", "unblocked", "system_unblocked"]), acts)
    pg.goto(BASE + "/comercial/clientes", wait_until="networkidle")
    L = ledger(pg, "Pizzaria Capa Teste")
    paid = [t for st, t in L if st == "paid"]
    record("Histórico: as duas mensalidades pagas, cada uma com Gs. 600.000 de comissão", len(paid) == 2 and all("600.000" in t for t in paid) and not [1 for st, _ in L if st == "late"], L)
    crow(pg, "Pizzaria Capa Teste").screenshot(path=f"{SHOTS}/3-pago-liberado.png")

    # ---- 7. Aba Vendas do vendedor: só os dados dele ----
    sql(f"insert into sales_clients(business_name, amount, start_date, due_day, first_due, status, rep_id) values ('Cliente da Lia', 200000, '{start}', 5, '{start}', 'active', '{lia}')")
    v = b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    v.goto(BASE + f"/v/{tk_marcos}?tab=ventas", wait_until="networkidle")
    txt = v.inner_text("[data-testid=rep-sales]") if v.locator("[data-testid=rep-sales]").count() else v.inner_text("body")[:400]
    record("Vendas do Marcos: o cliente dele com sistema e valor", "Pizzaria Capa Teste" in txt and "750.000" in txt, txt[:400])
    record("Vendas do Marcos: não vê clientes de outro vendedor nem venda direta", "Cliente da Lia" not in txt and "Loja Direta" not in txt)
    gen = v.inner_text("[data-testid=rep-com-gen]"); pend = v.inner_text("[data-testid=rep-com-pending]"); paidt = v.inner_text("[data-testid=rep-com-paid]")
    record("Vendas do Marcos: comissão gerada 1.200.000, pendente 1.200.000, paga 0", "1.200.000" in gen and "1.200.000" in pend and "Gs. 0" in paidt, [gen, pend, paidt])
    record("Vendas do Marcos: total acumulado", "Total acumulado: Gs. 1.200.000" in txt.replace("\n", " "), txt[:600])
    v.screenshot(path=f"{SHOTS}/4-vendas-vendedor.png", full_page=True)
    v.goto(BASE + f"/v/{tk_lia}?tab=ventas", wait_until="networkidle")
    txt = v.inner_text("[data-testid=rep-sales]")
    record("Vendas da Lia: só o cliente dela", "Cliente da Lia" in txt and "Pizzaria Capa Teste" not in txt, txt[:300])
    v.goto(BASE + "/comercial/clientes", wait_until="networkidle")
    record("Vendedor (link) não entra no Painel", "/comercial/clientes" not in v.url or v.locator("[data-testid=client-list]").count() == 0, v.url)

    # Dono marca a comissão do mês como paga → vira paga no link do vendedor
    pg.goto(BASE + "/comercial/resumo", wait_until="networkidle")
    pg.locator("[data-testid=resumo-com-row]", has_text="Marcos").locator("[data-testid=resumo-com-pay]").click(); pg.wait_for_timeout(2500)
    v.goto(BASE + f"/v/{tk_marcos}?tab=ventas", wait_until="networkidle")
    gen = v.inner_text("[data-testid=rep-com-gen]"); paidt = v.inner_text("[data-testid=rep-com-paid]"); pend = v.inner_text("[data-testid=rep-com-pending]")
    record("Comissão marcada como paga aparece como paga para o vendedor", "1.200.000" in paidt and "Gs. 0" in pend, [gen, pend, paidt])
    pg.goto(BASE + "/comercial/resumo", wait_until="networkidle")
    rr = pg.locator("[data-testid=resumo-com-row]", has_text="Marcos").inner_text()
    record("Resumo: comissão do Marcos 1.200.000 e a parte da empresa 300.000", "1.200.000" in rr and "300.000" in rr, rr)

    # ---- 8. Permissões do sócio ----
    q = b.new_page(viewport={"width": 390, "height": 844}); login(q, "socio@p47.test")
    q.goto(BASE + "/comercial/clientes", wait_until="networkidle")
    record("Sócio vê os clientes", crow(q, "Pizzaria Capa Teste").count() == 1)
    record("Sócio não cria acesso nem gera link de pagamento", q.locator("[data-testid=access-open]").count() == 0 and q.locator("[data-testid=paylink]").count() == 0)
    q.goto(BASE + "/comercial/resumo", wait_until="networkidle")
    record("Sócio não muda a regra de comissão nem marca paga", q.locator("[data-testid=resumo-com-rule]").count() == 0 and q.locator("[data-testid=resumo-com-pay]").count() == 0)
    record("Sem erros de JavaScript na tela", not errs, errs)
    b.close()
print(f"\n{sum(res)}/{len(res)} ok"); sys.exit(0 if all(res) else 1)
