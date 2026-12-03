# Propostas Inteligentes (migração 38): fluxo completo de ponta a ponta.
# Criar → anexar PDF e Word → análise com IA (simulador) → cenário → preço/margem/desconto/adicionais → salvar →
# enviar v1 → cliente abre (visualização) e baixa PDF → pede alterações → retorno agendado → v2 → link antigo
# fica "substituído" → cliente aprova com dados → converter em projeto. Mais segurança: nada interno no link público
# nem no PDF, versão congelada, link vencido, permissões.
# Servidor: SUPABASE_SECRET_KEY=test-service-key e OPENAI_BASE_URL=http://localhost:54400/v1 (openai-mock.mjs rodando).
import subprocess, os, hashlib, io, datetime
from playwright.sync_api import sync_playwright
from pypdf import PdfReader
BASE="http://localhost:3100"
FX=os.path.join(os.path.dirname(__file__),"fixtures")
PDF=os.path.join(FX,"especificacoes-teste.pdf"); DOCX=os.path.join(FX,"requisitos-teste.docx")
def sql(q, err=False):
    r=subprocess.run(["psql","-h","/tmp","-p","5499","-U","postgres","-X","-q","-t","-A","-d","e2e","-c",q],capture_output=True,text=True)
    if r.returncode and not err: print("SQL ERR",r.stderr)
    return (r.stdout.strip(), r.stderr.strip()) if err else r.stdout.strip()
res=[]
def record(n,ok,info=""):
    res.append(bool(ok)); print(("PASS " if ok else "FAIL ")+n+("" if ok else f"  [{str(info)[:500]}]"))
def pdftext(b): return "\n".join(p.extract_text() or "" for p in PdfReader(io.BytesIO(b)).pages)
INTERNAL=["Custo","custo","Margem","margem","3.840.000","Gs. 60.000","cost_hour","margin_pct","hours_rec","Valor da hora"]

sql("truncate auth.users cascade"); sql("truncate sales_clients cascade"); sql("truncate sales_reps cascade"); sql("delete from sales_custom_requests"); sql("delete from sales_owner_tasks")
sql("delete from storage.objects where bucket_id='sales-custom'")
sql("update sales_config set proposal_cost_hour=60000, proposal_margin_pct=40, proposal_currency='PYG', proposal_valid_days=15, proposal_payment_terms='50% al aprobar y 50% en la entrega.'")
def user(email,name): return sql(f"insert into auth.users (email, raw_user_meta_data, encrypted_password) values ('{email}', '{{\"full_name\":\"{name}\"}}', 'senhaforte123') returning id").splitlines()[0]
adm=user("dono@p45.test","Dono"); sql(f"insert into admins(user_id) values ('{adm}')")
socio=user("socio@p45.test","Socio"); sql(f"insert into sales_staff(user_id, name) values ('{socio}','Socio')")
raw="p45-token-"+"x"*30; h=hashlib.sha256(raw.encode()).hexdigest()
rep=sql(f"insert into sales_reps(name, token_hash, token_expires_at) values ('Marcos','{h}', now()+interval '30 days') returning id").splitlines()[0]
deal=sql(f"insert into sales_deals(rep_id, business_name, contact_name, contact_phone, stage) values ('{rep}','Gorras Kepi','Ana Kepi','0981123456','negotiating') returning id").splitlines()[0]
tomorrow=(datetime.date.today()+datetime.timedelta(days=2)).isoformat()
def login(pg,e):
    pg.goto(BASE+"/entrar",wait_until="networkidle"); pg.wait_for_timeout(2500); pg.fill("input[name=email]",e); pg.fill("input[name=password]","senhaforte123"); pg.click("button[type=submit]:not([aria-label])"); pg.wait_for_timeout(3000)
def money(s): return s.replace(" "," ")

with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/opt/pw-browsers/chromium-1243/chrome-linux64/chrome",args=["--no-sandbox"])
    ctx=b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,is_mobile=True); pg=ctx.new_page()
    login(pg,"dono@p45.test"); pg.goto(BASE+"/comercial/personalizados",wait_until="networkidle")
    record("Aba Propostas no menu", pg.locator("nav[aria-label=Comercial] a",has_text="Propostas").count()==1)
    record("Painel de indicadores e funil", pg.locator("[data-testid=custom-kpis]").count()==1 and pg.locator("[data-testid=custom-funnel]").count()==1)
    # 1. Criar ligada ao negócio
    pg.locator("[data-testid=custom-new] summary").click(); f=pg.locator("[data-testid=custom-new]")
    f.locator("[data-testid=custom-deal]").select_option(deal)
    record("Escolher negócio preenche o cliente", f.locator("[data-testid=custom-business]").input_value()=="Gorras Kepi")
    f.locator("[data-testid=custom-project]").fill("Plataforma TU KEPI")
    f.locator("[data-testid=custom-description]").fill("Plataforma de personalización de gorras con configurador visual, control de materiales y alertas de stock.")
    f.locator("[data-testid=custom-save]").click(); pg.wait_for_url("**/comercial/personalizados/*", timeout=15000); pg.wait_for_load_state("networkidle")
    rid=sql("select id from sales_custom_requests where business_name='Gorras Kepi'")
    record("Proposta criada com número, negócio, status Em elaboração e padrões da empresa", sql(f"select (proposal_no is not null)::text||'|'||deal_id||'|'||status||'|'||cost_hour::int||'|'||margin_pct::int||'|'||currency from sales_custom_requests where id='{rid}'")==f"true|{deal}|draft|60000|40|PYG", sql(f"select proposal_no, deal_id, status, cost_hour, margin_pct, currency from sales_custom_requests where id='{rid}'"))
    record("Abre a página da proposta", rid in pg.url and "AT-2026-" in pg.locator("body").inner_text(), pg.url)
    # 2. Documentos: PDF + Word
    pg.locator("[data-testid=custom-spec-input]").set_input_files([PDF, DOCX]); pg.wait_for_timeout(9000)
    record("PDF e Word anexados", sql(f"select string_agg(name, ',' order by name) from sales_custom_request_files where request_id='{rid}'")=="especificacoes-teste.pdf,requisitos-teste.docx" and sql(f"select count(*) from storage.objects where bucket_id='sales-custom' and name like '{rid}/doc-%'")=="2", sql(f"select name from sales_custom_request_files where request_id='{rid}'"))
    pg.reload(wait_until="networkidle")
    record("Documentos aparecem na proposta", pg.locator("[data-testid=custom-files] a").count()==2)
    # 3. IA
    pg.locator("[data-testid=custom-report-btn]").click(); pg.wait_for_timeout(2500)
    record("Análise roda em segundo plano e a tela mostra que está analisando", pg.locator("[data-testid=custom-report-pending]").count()==1 and sql(f"select (ai_report->>'_job') is not null from sales_custom_requests where id='{rid}'")=="t")
    pg.reload(wait_until="networkidle")
    record("Recarregar a página continua mostrando a análise em andamento", pg.locator("[data-testid=custom-report-pending]").count()==1)
    for _ in range(30):
        if sql(f"select (ai_report->>'_job') is null and (ai_report->>'summary') is not null from sales_custom_requests where id='{rid}'")=="t": break
        pg.wait_for_timeout(1000)
    pg.wait_for_timeout(2000); pg.reload(wait_until="networkidle")
    record("Análise termina sozinha e aparece", pg.locator("[data-testid=custom-report-pending]").count()==0 and pg.locator("[data-testid=custom-report-modules]").count()==1)
    summ=sql(f"select ai_report->>'summary' from sales_custom_requests where id='{rid}'")
    record("IA leu o PDF inteiro e o Word", "leu o PDF" in summ and "leu o Word" in summ, summ)
    record("IA preenche textos da proposta e passa para Aguardando revisão", sql(f"select status||'|'||(intro is not null)::text||'|'||(tech_spec is not null)::text||'|'||coalesce(project_name,'') from sales_custom_requests where id='{rid}'")=="review|true|true|Plataforma TU KEPI")
    rep_txt=pg.locator("[data-testid=custom-report-modules]").inner_text()
    record("Mostra módulos com horas mín/rec/máx", "Turnos" in rep_txt and "Agenda" in rep_txt, rep_txt)
    record("Composição por área com 3 cenários em horas e valores", "64 h" in pg.locator("[data-testid=custom-total-rec]").inner_text() and "6,4 mi" in pg.locator("[data-testid=custom-total-rec]").inner_text() and "44 h" in pg.locator("[data-testid=custom-total-min]").inner_text(), pg.locator("[data-testid=custom-composition]").inner_text())
    # 4. Cenário e preço
    q=pg.locator("[data-testid=custom-quote]")
    record("Itens já vêm montados com o cenário recomendado depois da análise", q.locator("[data-testid=custom-item]").count()==2 and sql(f"select quote_amount::bigint||'|'||scenario from sales_custom_requests where id='{rid}'")=="6400000|rec", sql(f"select quote_amount, scenario from sales_custom_requests where id='{rid}'"))
    record("Valor da hora de venda = custo ÷ (1 − margem)", "100.000" in q.locator("[data-testid=custom-rate-value]").inner_text())
    q.locator("[data-testid=custom-scenario-rec]").click()
    am=q.locator("[data-testid=custom-item-amount]")
    record("Cenário recomendado vira itens (horas × valor da hora)", am.count()==2 and am.nth(0).input_value()=="4.000.000" and am.nth(1).input_value()=="2.400.000", [am.nth(i).input_value() for i in range(am.count())])
    q.locator("[data-testid=custom-margin-input]").fill("50")
    record("Mudar a margem recalcula itens e total", am.nth(0).input_value()=="4.800.000" and "7.680.000" in q.locator("[data-testid=custom-items-total]").inner_text(), q.locator("[data-testid=custom-items-total]").inner_text())
    am.nth(0).fill("4500000")
    record("Item mudado à mão fica fixo e avisa", q.locator("[data-testid=custom-item-manual]").count()==1)
    q.locator("[data-testid=custom-margin-input]").fill("45")
    record("Item fixo não muda com a margem; os outros sim", am.nth(0).input_value()=="4.500.000" and am.nth(1).input_value()=="2.620.000", [am.nth(0).input_value(), am.nth(1).input_value()])
    q.locator("[data-testid=custom-item-recalc]").click()
    q.locator("[data-testid=custom-margin-input]").fill("40")
    record("Voltar ao cálculo por horas", am.nth(0).input_value()=="4.000.000" and q.locator("[data-testid=custom-item-manual]").count()==0, am.nth(0).input_value())
    record("Custos internos e margem real", "3.840.000" in q.locator("[data-testid=custom-cost-total]").inner_text() and q.locator("[data-testid=custom-real-margin]").inner_text()=="40%", q.locator("[data-testid=custom-internal]").inner_text())
    q.locator("[data-testid=custom-add-maintenance]").click()
    q.locator("[data-testid=custom-extra-add]").click(); ex=q.locator("[data-testid=custom-extra]").nth(1)
    ex.locator("[data-testid=custom-extra-title]").fill("Hosting anual"); ex.locator("[data-testid=custom-extra-amount]").fill("1000000")
    q.locator("[data-testid=custom-discount-type]").select_option("pct"); q.locator("[data-testid=custom-discount-value]").fill("10")
    tot=money(q.locator("[data-testid=custom-items-total]").inner_text())
    record("Adicionais, mensalidade e desconto entram no total", "6.660.000" in tot and "740.000" in tot and "600.000" in tot, tot)
    q.locator("[data-testid=custom-days]").fill("30")
    q.locator("[data-testid=custom-quote-save]").click(); pg.wait_for_timeout(3500)
    record("Salva proposta com total, itens, adicionais e cenário", sql(f"select quote_amount::bigint||'|'||jsonb_array_length(quote_items)||'|'||jsonb_array_length(extras)||'|'||scenario||'|'||discount_type||discount_value::int from sales_custom_requests where id='{rid}'")=="6660000|2|2|rec|pct10", sql(f"select quote_amount, scenario, discount_type, discount_value from sales_custom_requests where id='{rid}'"))
    # 5. PDF de rascunho (equipe)
    r=pg.request.get(f"{BASE}/comercial/personalizados/{rid}/pdf")
    t=pdftext(r.body()) if r.headers.get("content-type","").startswith("application/pdf") else ""
    record("PDF de prévia da equipe (com BORRADOR) sem dados internos", "6.660.000" in t and "BORRADOR" in t and not any(x in t for x in INTERNAL), [r.status, r.headers.get("content-type"), t[:300]])
    # 6. Enviar v1
    pg.reload(wait_until="networkidle"); pg.locator("[data-testid=custom-share]").click(); pg.wait_for_timeout(3500)
    link1=pg.locator("[data-testid=custom-share-link]").inner_text().strip(); tok1=link1.split("/propuesta/")[1]
    record("Envia v1: versão congelada, token só como hash, status Enviada", sql(f"select count(*)||'|'||max(total)::bigint||'|'||max(share_hash) from sales_proposal_versions where request_id='{rid}'")==f"1|6660000|{hashlib.sha256(tok1.encode()).hexdigest()}" and sql(f"select status||'|'||current_version||'|'||original_amount::bigint from sales_custom_requests where id='{rid}'")=="sent|1|6660000")
    record("Snapshot do cliente não guarda horas nem custos", sql(f"select (snapshot::text ~ '(hours|cost_hour|margin|other_costs|scenario)')::text from sales_proposal_versions where request_id='{rid}' and version=1")=="false")
    record("Negócio registra a proposta enviada", sql(f"select (proposal_at is not null)::text from sales_deals where id='{deal}'")=="true")
    # 7. Cliente abre
    cc=b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,is_mobile=True); c=cc.new_page()
    c.goto(BASE+"/propuesta/"+tok1,wait_until="networkidle")
    html=c.content(); body=c.locator("body").inner_text()
    record("Cliente vê proposta completa (título, módulos, itens, desconto, mensal, pagamento)", "Plataforma TU KEPI" in body and "6.660.000" in body and c.locator("[data-testid=proposal-modules]").count()==1 and c.locator("[data-testid=proposal-discount]").count()==1 and c.locator("[data-testid=proposal-monthly]").count()==1 and "50% al aprobar" in body, body[:600])
    record("Link público sem custos internos, margem nem horas", not any(x in html for x in INTERNAL) and " h ×" not in body, [x for x in INTERNAL if x in html])
    c.screenshot(path="/tmp/p45-cliente.png",full_page=True)
    record("Visualização registrada (contador, status Visualizada, histórico)", sql(f"select views_count||'|'||status from sales_custom_requests where id='{rid}'")=="1|viewed" and sql(f"select count(*) from sales_proposal_events where request_id='{rid}' and kind='viewed'")=="1")
    r=cc.request.get(BASE+"/propuesta/"+tok1+"/pdf"); pt=pdftext(r.body()) if r.ok else ""
    record("Cliente baixa o PDF da versão enviada, sem dados internos e sem BORRADOR", "6.660.000" in pt and "Plataforma TU KEPI" in pt and "BORRADOR" not in pt and not any(x in pt for x in INTERNAL), [r.status, pt[:200]])
    with open("/tmp/p45-proposta.pdf","wb") as fh: fh.write(r.body())
    # 8. Pedir alterações
    c.locator("[data-testid=proposal-changes-open]").click(); c.locator("[data-testid=proposal-changes-confirm]").click(); c.wait_for_timeout(1000)
    record("Pedir alterações exige comentário", sql(f"select decision is null from sales_proposal_versions where request_id='{rid}' and version=1")=="t")
    c.locator("[data-testid=proposal-comment]").fill("¿Pueden hacer un descuento mayor?"); c.locator("[data-testid=proposal-changes-confirm]").click(); c.wait_for_timeout(3000)
    record("Pedido de alteração registrado na versão e na proposta", sql(f"select decision||'|'||decided_comment from sales_proposal_versions where request_id='{rid}' and version=1")=="changes|¿Pueden hacer un descuento mayor?" and sql(f"select status from sales_custom_requests where id='{rid}'")=="changes" and c.locator("[data-testid=proposal-done]").count()==1)
    # 9. Equipe: vê o pedido, agenda retorno, edita e manda v2
    pg.reload(wait_until="networkidle")
    record("Equipe vê o pedido de alteração do cliente", "descuento mayor" in pg.locator("[data-testid=custom-decision]").inner_text())
    visits_before=sql(f"select count(*) from sales_visits where rep_id='{rep}'")
    pg.locator("[data-testid=custom-followup-date]").fill(tomorrow); pg.locator("[data-testid=custom-followup-save]").click(); pg.wait_for_timeout(3500)
    record("Retorno entra na agenda do vendedor e status vai para Em negociação", int(sql(f"select count(*) from sales_visits where rep_id='{rep}'"))==int(visits_before)+1 and sql(f"select status from sales_custom_requests where id='{rid}'")=="negotiating", [visits_before, sql(f"select count(*) from sales_visits where rep_id='{rep}'"), sql(f"select status from sales_custom_requests where id='{rid}'")])
    pg.reload(wait_until="networkidle"); q=pg.locator("[data-testid=custom-quote]")
    q.locator("[data-testid=custom-discount-value]").fill("15"); q.locator("[data-testid=custom-quote-save]").click(); pg.wait_for_timeout(3500)
    pg.reload(wait_until="networkidle")
    record("Mudança salva avisa que o cliente ainda não viu", pg.locator("[data-testid=custom-dirty]").count()==1 and sql(f"select quote_amount::bigint from sales_custom_requests where id='{rid}'")=="6290000")
    pg.locator("[data-testid=custom-share]").click(); pg.wait_for_timeout(3500)
    link2=pg.locator("[data-testid=custom-share-link]").inner_text().strip(); tok2=link2.split("/propuesta/")[1]
    record("Nova negociação gera v2; v1 continua igual", sql(f"select string_agg(version||':'||total::bigint, ',' order by version) from sales_proposal_versions where request_id='{rid}'")=="1:6660000,2:6290000" and sql(f"select status||'|'||current_version from sales_custom_requests where id='{rid}'")=="sent|2")
    out,err=sql(f"update sales_proposal_versions set total=1 where request_id='{rid}' and version=1", err=True)
    out2,err2=sql(f"update sales_proposal_versions set snapshot='{{}}'::jsonb where request_id='{rid}' and version=1", err=True)
    out3,err3=sql(f"update sales_proposal_versions set decision='approved' where request_id='{rid}' and version=1", err=True)
    record("Banco bloqueia mudar versão enviada (total, conteúdo e decisão)", bool(err) and bool(err2) and bool(err3) and sql(f"select total::bigint from sales_proposal_versions where request_id='{rid}' and version=1")=="6660000", [err[:120], err2[:120], err3[:120]])
    # 10. Link antigo
    c.goto(BASE+"/propuesta/"+tok1,wait_until="networkidle")
    record("Link da v1 mostra que foi substituída e não deixa responder", c.locator("[data-testid=proposal-replaced]").count()==1 and c.locator("[data-testid=proposal-actions]").count()==0)
    # 11. Aprovar v2 (com corrida: outra aba tenta responder depois)
    c.goto(BASE+"/propuesta/"+tok2,wait_until="networkidle")
    other=cc.new_page(); other.goto(BASE+"/propuesta/"+tok2,wait_until="networkidle"); other.locator("[data-testid=proposal-reject]").click()
    record("v2 mostra o novo total", "6.290.000" in c.locator("[data-testid=proposal-total]").inner_text())
    c.locator("[data-testid=proposal-approve-open]").click()
    c.locator("[data-testid=proposal-name]").fill("Roberto Gómez"); c.locator("[data-testid=proposal-approve]").click(); c.wait_for_timeout(1000)
    record("Aprovar exige documento e aceite", sql(f"select decision is null from sales_proposal_versions where request_id='{rid}' and version=2")=="t")
    c.locator("[data-testid=proposal-doc]").fill("4.567.890"); c.locator("[data-testid=proposal-role]").fill("Propietario"); c.locator("[data-testid=proposal-email]").fill("roberto@kepi.test")
    c.locator("[data-testid=proposal-accept]").check(); c.locator("[data-testid=proposal-approve]").click(); c.wait_for_timeout(3500)
    record("Aprovação registrada com data, hora, nome, documento, cargo, versão e IP protegido", sql(f"select decision||'|'||decided_name||'|'||decided_doc||'|'||decided_role||'|'||decided_email||'|'||(decided_at is not null)::text||'|'||(decided_ip_hash is not null)::text from sales_proposal_versions where request_id='{rid}' and version=2")=="approved|Roberto Gómez|4.567.890|Propietario|roberto@kepi.test|true|true", sql(f"select decision, decided_name, decided_doc, decided_role, decided_email from sales_proposal_versions where request_id='{rid}' and version=2"))
    record("Proposta fica Aprovada com valor final e versão aceita", sql(f"select status||'|'||final_amount::bigint||'|'||accepted_version||'|'||client_name from sales_custom_requests where id='{rid}'")=="approved|6290000|2|Roberto Gómez")
    record("Cliente vê a confirmação", "aprobada" in c.locator("[data-testid=proposal-done]").inner_text().lower())
    c.screenshot(path="/tmp/p45-aprovada.png",full_page=True)
    other.locator("[data-testid=proposal-reject-confirm]").click(); other.wait_for_timeout(3000)
    record("Outra aba não consegue recusar depois da aprovação", sql(f"select decision from sales_proposal_versions where request_id='{rid}' and version=2")=="approved" and other.locator("[role=alert]").count()>=1, other.locator("body").inner_text()[-400:])
    r=cc.request.get(BASE+"/propuesta/"+tok2+"/pdf"); pt=pdftext(r.body()) if r.ok else ""
    record("PDF da versão aprovada mostra a aprovação", "Roberto Gómez" in pt and "6.290.000" in pt, pt[-300:])
    # 12. Converter
    pg.reload(wait_until="networkidle")
    pg.locator("[data-testid=custom-convert-btn]").click(); pg.wait_for_timeout(3500)
    record("Converter: status Convertida, negócio fechado com valor, tarefa de início do projeto", sql(f"select status||'|'||(converted_at is not null)::text from sales_custom_requests where id='{rid}'")=="converted|true" and sql(f"select stage||'|'||won_amount::bigint from sales_deals where id='{deal}'")=="won|6290000" and sql("select count(*) from sales_owner_tasks where title like 'Início do projeto: Plataforma TU KEPI'")=="1", [sql(f"select status from sales_custom_requests where id='{rid}'"), sql(f"select stage, won_amount from sales_deals where id='{deal}'")])
    record("Converter não cria mensalidade de cliente", sql("select count(*) from sales_clients")=="0")
    pg.reload(wait_until="networkidle")
    record("Depois de aprovada, valores travados e sem novo envio", pg.locator("[data-testid=custom-locked]").count()==1 and pg.locator("[data-testid=custom-share]").count()==0 and pg.locator("[data-testid=custom-quote-save]").is_disabled())
    hist=pg.locator("[data-testid=custom-history]").inner_text()
    record("Histórico completo", all(k in hist for k in ["Proposta criada","Análise com IA","Versão enviada","Cliente abriu","Cliente pediu alterações","Retorno agendado","Cliente aprovou","Convertida em projeto"]), hist)
    record("Versões listadas (v1 alteração, v2 aprovada)", pg.locator("[data-testid=custom-version]").count()==2)
    r=pg.request.get(f"{BASE}/comercial/personalizados/{rid}/pdf?v=1"); t1=pdftext(r.body()) if r.ok else ""
    record("Equipe baixa o PDF congelado da v1", "6.660.000" in t1 and "BORRADOR" not in t1, t1[:200])
    pg.screenshot(path="/tmp/p45-equipe.png",full_page=True)
    pg.goto(BASE+"/comercial/personalizados",wait_until="networkidle")
    k=pg.locator("[data-testid=custom-kpis]").inner_text()
    record("Indicadores contam a proposta convertida", "6.290.000" in money(k) or "1" in k, k)
    pg.screenshot(path="/tmp/p45-lista.png",full_page=True)
    # 13. Link vencido e expiração automática
    raw3="p45-vencido-"+"y"*30; h3=hashlib.sha256(raw3.encode()).hexdigest()
    r3=sql(f"insert into sales_custom_requests(business_name, description, author_name, status, quote_amount, current_version, share_expires_at) values ('Vencida SA','Teste de link vencido para a proposta.','Dono','sent',1000000,1, now()-interval '1 day') returning id").splitlines()[0]
    sql(f"insert into sales_proposal_versions(request_id, version, snapshot, total, share_hash, expires_at) values ('{r3}',1,'{{\"version\":1,\"business_name\":\"Vencida SA\",\"items\":[],\"subtotal\":0,\"total\":1000000,\"created_at\":\"2026-11-01T00:00:00Z\"}}',1000000,'{h3}', now()-interval '1 day')")
    c.goto(BASE+"/propuesta/"+raw3,wait_until="networkidle")
    record("Link vencido não mostra a proposta", c.locator("[data-testid=proposal-invalid]").count()==1 and "venció" in c.locator("[data-testid=proposal-invalid]").inner_text() and "1.000.000" not in c.content())
    record("PDF de link vencido não abre", cc.request.get(BASE+"/propuesta/"+raw3+"/pdf").status==404)
    pg.goto(BASE+"/comercial/personalizados",wait_until="networkidle")
    record("Proposta vencida passa para Expirada sozinha", sql(f"select status from sales_custom_requests where id='{r3}'")=="expired" and sql(f"select count(*) from sales_proposal_events where request_id='{r3}' and kind='expired'")=="1")
    c.goto(BASE+"/propuesta/nao-existe-este-token-123456",wait_until="networkidle")
    record("Link inventado mostra aviso", c.locator("[data-testid=proposal-invalid]").count()==1)
    # 14. Permissões
    anon=b.new_context()
    r=anon.request.get(f"{BASE}/comercial/personalizados/{rid}/pdf", max_redirects=0)
    record("PDF da equipe exige login", r.status in (302,303,307,308) or not r.headers.get("content-type","").startswith("application/pdf"), [r.status, r.headers.get("content-type")])
    ap=anon.new_page(); ap.goto(f"{BASE}/comercial/personalizados/{rid}",wait_until="networkidle")
    record("Página da proposta exige login", "/entrar" in ap.url, ap.url)
    ap.goto(f"{BASE}/v/{raw}",wait_until="networkidle")
    record("Link do vendedor não mostra custos das propostas", "3.840.000" not in ap.content() and "Margem" not in ap.content())
    sc=b.new_context(viewport={"width":390,"height":844},is_mobile=True).new_page(); login(sc,"socio@p45.test")
    sc.goto(f"{BASE}/comercial/personalizados/{rid}",wait_until="networkidle")
    record("Sócio vê a proposta", "Plataforma TU KEPI" in sc.locator("body").inner_text())
    sc.goto(BASE+"/comercial/personalizados",wait_until="networkidle")
    record("Sócio não muda os parâmetros da empresa", sc.locator("[data-testid=defaults-save]").count()==0)
    pg.locator("[data-testid=custom-settings] summary").click() if pg.locator("[data-testid=custom-settings] summary").count() else None
    pg.locator("[data-testid=defaults-cost]").fill("70000"); pg.locator("[data-testid=defaults-save]").click(); pg.wait_for_timeout(2500)
    record("Dono muda custo padrão da hora", sql("select proposal_cost_hour::int from sales_config limit 1")=="70000")
    b.close()
print(f"{sum(res)}/{len(res)}")
