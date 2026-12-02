# Painel Araújo Tech (migração 37): PDF de especificações no pedido personalizado, relatório com IA
# (simulador da OpenAI) e orçamento em itens que o cliente vê no link.
# Servidor: SUPABASE_SECRET_KEY=test-service-key e OPENAI_BASE_URL=http://localhost:54400/v1 (openai-mock.mjs rodando).
import subprocess, os, json
from playwright.sync_api import sync_playwright
BASE="http://localhost:3100"
PDF=os.path.join(os.path.dirname(__file__),"fixtures","especificacoes-teste.pdf")
IMG=os.path.join(os.path.dirname(__file__),"fixtures","imagem-sintetica-teste.jpg")
def sql(q):
    r=subprocess.run(["psql","-h","/tmp","-p","5499","-U","postgres","-X","-q","-t","-A","-d","e2e","-c",q],capture_output=True,text=True)
    if r.returncode: print("SQL ERR",r.stderr)
    return r.stdout.strip()
res=[]
def record(n,ok,info=""):
    res.append(ok); print(("PASS " if ok else "FAIL ")+n+("" if ok else f"  [{str(info)[:400]}]"))
sql("truncate auth.users cascade"); sql("truncate sales_reps cascade"); sql("delete from sales_custom_requests"); sql("delete from storage.objects where bucket_id='sales-custom'")
adm=sql("insert into auth.users (email, raw_user_meta_data, encrypted_password) values ('dono@p43.test', '{\"full_name\":\"Dono\"}', 'senhaforte123') returning id").splitlines()[0]
sql(f"insert into admins(user_id) values ('{adm}')")
rid=sql("insert into sales_custom_requests(business_name, contact_name, description, author_name) values ('Taller Norte','Luis','Quiere turnos con recordatorio y control de stock.','Dono') returning id").splitlines()[0]
def login(pg,e):
    pg.goto(BASE+"/entrar",wait_until="networkidle"); pg.wait_for_timeout(2500); pg.fill("input[name=email]",e); pg.fill("input[name=password]","senhaforte123"); pg.click("button[type=submit]:not([aria-label])"); pg.wait_for_timeout(3000)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/opt/pw-browsers/chromium-1243/chrome-linux64/chrome",args=["--no-sandbox"])
    pg=b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,is_mobile=True).new_page()
    login(pg,"dono@p43.test"); pg.goto(BASE+"/comercial/personalizados",wait_until="networkidle")
    card=pg.locator("[data-testid=custom-card]",has_text="Taller Norte")
    record("Botão para gerar relatório sem PDF", card.locator("[data-testid=custom-report-btn]").count()==1)
    card.locator("[data-testid=custom-spec-input]").set_input_files(PDF); pg.wait_for_timeout(8000)
    record("PDF guardado no pedido", sql(f"select spec_name from sales_custom_requests where id='{rid}'")=="especificacoes-teste.pdf" and sql(f"select count(*) from storage.objects where bucket_id='sales-custom' and name like '{rid}/spec-%'")=="1", card.inner_text())
    record("Relatório gerado lendo o PDF", "leu o PDF" in sql(f"select ai_report->>'summary' from sales_custom_requests where id='{rid}'"))
    pg.goto(BASE+"/comercial/personalizados",wait_until="networkidle")
    card=pg.locator("[data-testid=custom-card]",has_text="Taller Norte")
    rep=card.locator("[data-testid=custom-report]").text_content()
    record("Cartão mostra o relatório (módulos, perguntas, complexidade)", "Turnos" in rep and "Perguntar ao cliente" in rep and "Média" in rep, rep)
    record("Cartão mostra o PDF", card.locator("[data-testid=custom-spec] a").count()==1)
    card.locator("[data-testid=custom-quote-open]").click()
    card.locator("[data-testid=custom-use-suggested]").click()
    record("Itens sugeridos pela IA entram no orçamento", card.locator("[data-testid=custom-item]").count()==2)
    record("IA mostra as horas de cada item", card.locator("[data-testid=custom-item-hours]").count()==2 and "40 h" in card.locator("[data-testid=custom-item-hours]").first.inner_text())
    card.locator("[data-testid=custom-rate-input]").fill("50000")
    am=card.locator("[data-testid=custom-item-amount]")
    record("Valor da hora preenche os itens sozinho: horas × valor da hora", am.nth(0).input_value()=="2.000.000" and am.nth(1).input_value()=="1.200.000", [am.nth(0).input_value(), am.nth(1).input_value()])
    card.locator("[data-testid=custom-rate-input]").fill("60000")
    record("Mudar o valor da hora muda todos os itens e o total", am.nth(0).input_value()=="2.400.000" and am.nth(1).input_value()=="1.440.000" and "3.840.000" in card.locator("[data-testid=custom-items-total]").inner_text(), card.locator("[data-testid=custom-items-total]").inner_text())
    am.nth(0).fill("2500000")
    record("Item mudado à mão fica fixo e avisa", card.locator("[data-testid=custom-item-manual]").count()==1)
    card.locator("[data-testid=custom-rate-input]").fill("50000")
    record("Item fixo não muda com o valor da hora; os outros sim", am.nth(0).input_value()=="2.500.000" and am.nth(1).input_value()=="1.200.000", [am.nth(0).input_value(), am.nth(1).input_value()])
    card.locator("[data-testid=custom-item-hours-input]").nth(1).fill("30")
    record("Mudar as horas recalcula o item", am.nth(1).input_value()=="1.500.000", am.nth(1).input_value())
    card.locator("[data-testid=custom-item-add]").click(); last=card.locator("[data-testid=custom-item]").nth(2)
    last.locator("[data-testid=custom-item-title]").fill("Instalación y capacitación"); last.locator("[data-testid=custom-item-amount]").fill("500000")
    record("Total soma os itens", "4.500.000" in card.locator("[data-testid=custom-items-total]").inner_text(), card.locator("[data-testid=custom-items-total]").inner_text())
    card.locator("[data-testid=custom-days]").fill("45"); card.locator("[data-testid=custom-quote-save]").click(); pg.wait_for_timeout(3000)
    record("Salva itens e total", sql(f"select quote_amount::bigint||'|'||jsonb_array_length(quote_items) from sales_custom_requests where id='{rid}'")=="4500000|3")
    pg.screenshot(path="/tmp/p43-painel.png",full_page=True)
    pg.goto(BASE+"/comercial/personalizados",wait_until="networkidle")
    card=pg.locator("[data-testid=custom-card]",has_text="Taller Norte"); card.locator("[data-testid=custom-quote-open]").click()
    record("Itens voltam salvos ao abrir de novo (com horas e item fixo)", card.locator("[data-testid=custom-item]").count()==3 and card.locator("[data-testid=custom-item-manual]").count()==1 and card.locator("[data-testid=custom-item-hours-input]").nth(1).input_value()=="30")
    card.locator("[data-testid=custom-share]").click(); pg.wait_for_timeout(3000)
    link=card.locator("[data-testid=custom-share-link]").inner_text().strip()
    q=b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,is_mobile=True).new_page()
    q.goto(BASE+link[link.index("/propuesta/"):],wait_until="networkidle")
    it=q.locator("[data-testid=proposal-items]").inner_text()
    record("Cliente vê o orçamento detalhado com total", "Módulo de turnos" in it and "2.500.000" in it and "Instalación y capacitación" in it and "4.500.000" in it, it)
    q.screenshot(path="/tmp/p43-cliente.png",full_page=True)
    # Remover itens volta ao valor único
    card.locator("[data-testid=custom-item] button[aria-label='Remover item']").first.click()
    record("Remover item recalcula o total", "2.000.000" in card.locator("[data-testid=custom-items-total]").inner_text())
    b.close()
print(f"{sum(res)}/{len(res)}")
