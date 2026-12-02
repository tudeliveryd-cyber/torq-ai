# Painel Araújo Tech: resumo do mês, comissão dos vendedores e link de pagamento (Pagopar simulado).
# O servidor precisa rodar com PAGOPAR_PUBLIC_KEY=pub-test PAGOPAR_PRIVATE_KEY=priv-test PAGOPAR_API_URL=http://localhost:54500/api
import subprocess, sys, json, hashlib, threading, urllib.request, urllib.parse
from http.server import BaseHTTPRequestHandler, HTTPServer
from playwright.sync_api import sync_playwright
BASE="http://localhost:3100"
def sql(q):
    r=subprocess.run(["psql","-h","/tmp","-p","5499","-U","postgres","-X","-q","-t","-A","-d","e2e","-c",q],capture_output=True,text=True)
    if r.returncode: print("SQL ERR",r.stderr)
    return r.stdout.strip()
res=[]
def record(n,ok,info=""):
    res.append(ok); print(("PASS " if ok else "FAIL ")+n+("" if ok else f"  [{str(info)[:400]}]"))
sha1=lambda s: hashlib.sha1(s.encode()).hexdigest()
# Pagopar simulado
PP={"orders":[], "paid":set()}
class H(BaseHTTPRequestHandler):
    def log_message(self,*a): pass
    def do_POST(self):
        b=json.loads(self.rfile.read(int(self.headers["content-length"])))
        if self.path.endswith("iniciar-transaccion"):
            okt=b["token"]==sha1("priv-test"+b["id_pedido_comercio"]+str(b["monto_total"]))
            PP["orders"].append(b)
            out={"respuesta":okt,"resultado":[{"data":"hash"+str(len(PP["orders"])),"pedido":"1"}] if okt else "Token no coincide."}
        else:
            h=b["hash_pedido"]; out={"respuesta":b["token"]==sha1("priv-testCONSULTA"),"resultado":[{"pagado":h in PP["paid"],"cancelado":False,"hash_pedido":h}]}
        d=json.dumps(out).encode(); self.send_response(200); self.send_header("content-type","application/json"); self.end_headers(); self.wfile.write(d)
srv=HTTPServer(("localhost",54500),H); threading.Thread(target=srv.serve_forever,daemon=True).start()
def notify(h, pagado=True, token=None):
    body=json.dumps({"resultado":[{"pagado":pagado,"hash_pedido":h,"token":token or sha1("priv-test"+h),"monto":"150000.00"}],"respuesta":True}).encode()
    req=urllib.request.Request(BASE+"/api/pagopar",data=body,headers={"content-type":"application/json"},method="POST")
    try:
        with urllib.request.urlopen(req) as r: return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e: return e.code, None

sql("truncate auth.users cascade"); sql("truncate sales_clients cascade"); sql("truncate sales_reps cascade"); sql("delete from sales_products")
sql("update sales_config set auto_block=false, commission_mode='recurring', commission_pct=10, commission_fixed=0")
def user(email,name):
    u=sql(f"insert into auth.users (email, raw_user_meta_data, encrypted_password) values ('{email}', '{{\"full_name\":\"{name}\"}}', 'senhaforte123') returning id").splitlines()[0]; return u
adm=user("adm@p38.test","Jean Admin"); sql(f"insert into admins(user_id) values ('{adm}')")
socio=user("socio@p38.test","Socio"); sql(f"insert into sales_staff(user_id, name) values ('{socio}','Socio')")
r1=sql("insert into sales_reps(name) values ('Marcos') returning id").splitlines()[0]
r2=sql("insert into sales_reps(name) values ('Lia') returning id").splitlines()[0]
sql("insert into sales_products(name, connector) values ('TORQ AI','torq'),('Vitrix','vitrix')")
pt=sql("select id from sales_products where connector='torq'"); pv=sql("select id from sales_products where connector='vitrix'")
c1=sql(f"insert into sales_clients(business_name,amount,start_date,due_day,first_due,product_id,rep_id,contact_phone,contact_name) values ('Oficina Uno',200000,'2026-10-01',10,'2026-10-10','{pt}','{r1}','0981 111 222','Pedro Uno') returning id").splitlines()[0]
c2=sql(f"insert into sales_clients(business_name,amount,start_date,due_day,first_due,product_id,rep_id) values ('Oficina Dos',100000,'2026-10-01',10,'2026-10-10','{pt}','{r1}') returning id").splitlines()[0]
c3=sql(f"insert into sales_clients(business_name,amount,start_date,due_day,first_due,product_id,rep_id) values ('Loja Tres',50000,'2026-11-05',5,'2026-11-05','{pv}','{r2}') returning id").splitlines()[0]
sql(f"insert into sales_client_payments(client_id,period,amount,paid_at) values ('{c1}','2026-10-01',200000,'2026-10-09 15:00+00'),('{c1}','2026-11-01',200000,'2026-12-01 15:00+00'),('{c2}','2026-10-01',100000,'2026-10-10 15:00+00'),('{c3}','2026-11-01',50000,'2026-12-01 18:00+00')")
def login(pg,e):
    pg.goto(BASE+"/entrar",wait_until="networkidle"); pg.fill("input[name=email]",e); pg.fill("input[name=password]","senhaforte123"); pg.click("button[type=submit]:not([aria-label])"); pg.wait_for_timeout(3000)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/opt/pw-browsers/chromium-1243/chrome-linux64/chrome",args=["--no-sandbox"])
    pg=b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,is_mobile=True).new_page()
    login(pg,"adm@p38.test"); pg.goto(BASE+"/comercial/resumo?m=2026-12",wait_until="networkidle")
    k=lambda l: pg.locator(f"[data-testid='resumo-kpi-{l}']").inner_text()
    record("Aba Resumo no menu", pg.get_by_role("link",name="Resumo").count()>=1)
    record("Receita mensal dos ativos", "350.000" in k("Receita mensal") and "3 cliente" in k("Receita mensal"), k("Receita mensal"))
    record("Recebido este mês (pagos em dezembro)", "250.000" in k("Recebido este mês"), k("Recebido este mês"))
    record("Em atraso: Oficina Dos (novembro)", "100.000" in k("Em atraso") and "1 cliente" in k("Em atraso"), k("Em atraso"))
    rows=pg.locator("[data-testid=resumo-sys-row]").all_inner_texts()
    record("Por sistema: TORQ AI, Vitrix e total", len(rows)==3 and rows[0].startswith("TORQ AI") and "Vitrix" in rows[1] and rows[2].startswith("Total"), rows)
    com=pg.locator("[data-testid=resumo-com-row]").all_inner_texts()
    record("Comissão 10% das mensalidades pagas no mês", any("Marcos" in r and "20.000" in r for r in com) and any("Lia" in r and "5.000" in r for r in com), com)
    pg.screenshot(path="/tmp/p38-resumo.png",full_page=True)
    # regra: só 1º mês
    pg.locator("[data-testid=resumo-com-rule]").click(); pg.select_option("[data-testid=resumo-com-mode]","first"); pg.locator("[data-testid=resumo-commission] button[type=submit]").click(); pg.wait_for_timeout(2500)
    pg.goto(BASE+"/comercial/resumo?m=2026-12",wait_until="networkidle")
    com=pg.locator("[data-testid=resumo-com-row]").all_inner_texts()
    record("Regra só do 1º mês: Marcos não ganha (renovação), Lia ganha (cliente novo)", sql("select commission_mode from sales_config")=="first" and any("Marcos" in r and "Gs. 0" in r for r in com) and any("Lia" in r and "5.000" in r for r in com), com)
    pg.locator("[data-testid=resumo-com-row]",has_text="Lia").locator("[data-testid=resumo-com-pay]").click(); pg.wait_for_timeout(2500); pg.goto(BASE+"/comercial/resumo?m=2026-12",wait_until="networkidle")
    record("Marca a comissão como paga", sql(f"select amount from sales_commission_payouts where rep_id='{r2}' and period='2026-12-01'")=="5000" and "Paga em" in pg.locator("[data-testid=resumo-com-row]",has_text="Lia").inner_text())
    # link de pagamento
    pg.goto(BASE+"/comercial/clientes",wait_until="networkidle")
    row=pg.locator("[data-testid=client-row]",has_text="Oficina Dos")
    row.locator("[data-testid=paylink-open]").click()
    row.locator("input[name=doc]").fill("4247903"); row.locator("input[name=email]").fill("dos@oficina.test")
    row.locator("[data-testid=paylink-submit]").click(); pg.wait_for_timeout(3500)
    o=PP["orders"][-1] if PP["orders"] else {}
    record("Pedido no Pagopar com o valor, o token certo e os dados de quem paga", o.get("monto_total")==100000 and o.get("comprador",{}).get("documento")=="4247903" and o.get("comprador",{}).get("email")=="dos@oficina.test", o)
    link=row.locator("[data-testid=paylink-result]").inner_text() if row.locator("[data-testid=paylink-result]").count() else ""
    wa=row.locator("[data-testid=paylink-wa]").get_attribute("href") if row.locator("[data-testid=paylink-wa]").count() else ""
    record("Mostra o link do Pagopar e o WhatsApp pronto", "https://www.pagopar.com/pagos/hash1" in link and "pagopar.com" in urllib.parse.unquote(wa or ""), link[:200])
    record("Cobrança pendente guardada (mês em aberto: novembro)", sql("select period||'|'||amount||'|'||status||'|'||provider_ref from sales_charges")=="2026-11-01|100000|pending|hash1")
    record("Guarda CI e e-mail no cliente", sql(f"select billing_doc||'|'||billing_email from sales_clients where id='{c2}'")=="4247903|dos@oficina.test")
    pg.screenshot(path="/tmp/p38-paylink.png",full_page=True)
    record("Aviso com token errado é recusado", notify("hash1",token="x")[0]==400 and sql("select status from sales_charges")=="pending")
    st,body=notify("hash1")
    record("Aviso do Pagopar marca pago sozinho e responde o resultado", st==200 and isinstance(body,list) and sql(f"select count(*) from sales_client_payments where client_id='{c2}' and period='2026-11-01'")=="1" and sql("select status from sales_charges")=="paid", [st,body])
    record("Histórico mostra pago pelo link", "link de pagamento" in sql(f"select detail from sales_client_log where client_id='{c2}' and action='paid'"))
    record("Aviso repetido não duplica", notify("hash1")[0]==200 and sql(f"select count(*) from sales_client_payments where client_id='{c2}'")=="2")
    # conferir pela rotina diária (aviso não chegou)
    pg.goto(BASE+"/comercial/clientes",wait_until="networkidle")
    row=pg.locator("[data-testid=client-row]",has_text="Oficina Uno"); row.locator("[data-testid=paylink-open]").click()
    row.locator("input[name=doc]").fill("1234567"); row.locator("input[name=email]").fill("uno@oficina.test"); row.locator("[data-testid=paylink-submit]").click(); pg.wait_for_timeout(3500)
    h2=sql(f"select provider_ref from sales_charges where client_id='{c1}'")
    pg.goto(BASE+"/comercial/clientes",wait_until="networkidle")
    row=pg.locator("[data-testid=client-row]",has_text="Oficina Uno")
    record("Link pendente aparece no cliente", row.locator("[data-testid=paylink-pending]").count()==1)
    row.locator("[data-testid=paylink-check]").click(); pg.wait_for_timeout(2500)
    record("Conferir: ainda não pago", "Ainda não foi pago" in row.locator("[data-testid=paylink-check-msg]").inner_text())
    PP["paid"].add(h2)
    req=urllib.request.Request(BASE+"/api/cron/comercial",headers={"authorization":"Bearer test-cron-secret"})
    with urllib.request.urlopen(req) as r: cr=json.loads(r.read())
    record("Rotina diária confere o Pagopar e marca pago", cr.get("charges",{}).get("paid")==1 and sql(f"select status from sales_charges where client_id='{c1}'")=="paid", cr)
    # sócio
    p3=b.new_context(viewport={"width":390,"height":844}).new_page(); login(p3,"socio@p38.test")
    p3.goto(BASE+"/comercial/resumo?m=2026-12",wait_until="networkidle")
    record("Sócio vê o resumo e a comissão, mas não muda a regra nem marca paga", p3.locator("[data-testid=resumo-commission]").count()==1 and p3.locator("[data-testid=resumo-com-rule]").count()==0 and p3.locator("[data-testid=resumo-com-pay]").count()==0)
    p3.goto(BASE+"/comercial/clientes",wait_until="networkidle")
    record("Sócio não gera link de pagamento", p3.locator("[data-testid=paylink]").count()==0)
    b.close()
srv.shutdown()
print(f"\n{sum(res)}/{len(res)}"); sys.exit(0 if all(res) else 1)
