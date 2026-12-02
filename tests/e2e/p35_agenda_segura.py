"""
Teste ponta a ponta da migração 29 (Comercial): excluir com confirmação, desfazer, visita extra e relatório.
Requisitos: PostgreSQL de teste (porta 5499, banco e2e com todas as migrações), supa-shim.mjs rodando e
o Next.js em http://localhost:3100 com SUPABASE_SECRET_KEY=test-service-key (ver tests/README.md).
Uso: python3 tests/e2e/p35_agenda_segura.py [pasta-das-fotos]
"""
import datetime, hashlib, subprocess, sys, os
from playwright.sync_api import sync_playwright

BASE = "http://localhost:3100"
SHOTS = sys.argv[1] if len(sys.argv) > 1 else "/tmp"
os.makedirs(SHOTS, exist_ok=True)
RES = []

def sql(q):
    r = subprocess.run(["psql", "-h", "/tmp", "-p", "5499", "-U", "postgres", "-X", "-q", "-t", "-A", "-d", "e2e", "-c", q], capture_output=True, text=True)
    if r.returncode != 0:
        raise RuntimeError(r.stderr)
    return r.stdout.strip()

def record(name, ok, info=""):
    RES.append((name, bool(ok)))
    print(("OK   " if ok else "FALHA") + " " + name + ("" if ok else f"  [{str(info)[:300]}]"))

# ---------- dados ----------
sql("truncate public.sales_visits, public.sales_reps, public.sales_products, public.sales_deals, public.sales_clients, public.sales_staff cascade")
sql("delete from auth.users where email like '%@p35.test'")
adm = sql("insert into auth.users (email, raw_user_meta_data, encrypted_password) values ('adm@p35.test', '{\"full_name\":\"Jean Carlos\"}', 'senha-teste-123') returning id")
sql(f"insert into public.admins (user_id) values ('{adm}') on conflict do nothing")
RAW = "token-teste-p35-abcdefghijklmnop"
H = hashlib.sha256(RAW.encode()).hexdigest()
rep = sql(f"insert into public.sales_reps (name, token_hash, token_expires_at) values ('Carlos Benítez', '{H}', now() + interval '30 days') returning id")
rep2 = sql("insert into public.sales_reps (name) values ('Ana Duarte') returning id")
prod = sql("insert into public.sales_products (name) values ('TORQ AI') returning id")
py = datetime.datetime.utcnow() - datetime.timedelta(hours=3)
today = py.strftime("%Y-%m-%d")
def at(h):  # hoje, hora h (Asunción)
    return f"{today} {h:02d}:00:00-03"
d1 = sql(f"insert into public.sales_deals (rep_id, business_name, city) values ('{rep}', 'Taller Don Ramón', 'Santa Rita') returning id")
v1 = sql(f"insert into public.sales_visits (rep_id, deal_id, business_name, city, scheduled_at, instructions) values ('{rep}', '{d1}', 'Taller Don Ramón', 'Santa Rita', '{at(23)}', 'Mostrar orçamento por link') returning id")
d2 = sql(f"insert into public.sales_deals (rep_id, business_name, stage) values ('{rep}', 'Moto Repuestos Sur', 'visited') returning id")
v2 = sql(f"insert into public.sales_visits (rep_id, deal_id, business_name, scheduled_at, status, reported_at, result_notes) values ('{rep}', '{d2}', 'Moto Repuestos Sur', '{at(0)}', 'done', now(), 'Gostou do sistema') returning id")
d3 = sql(f"insert into public.sales_deals (rep_id, business_name) values ('{rep2}', 'Oficina da Ana') returning id")
v3 = sql(f"insert into public.sales_visits (rep_id, deal_id, business_name, scheduled_at) values ('{rep2}', '{d3}', 'Oficina da Ana', '{at(22)}') returning id")

with sync_playwright() as p:
    b = p.chromium.launch(**({"executable_path": os.environ["PW_EXE"]} if os.environ.get("PW_EXE") else {}))
    c = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True, locale="pt-BR")
    pg = c.new_page()
    pg.goto(BASE + "/entrar", wait_until="networkidle")
    pg.fill("[data-testid=login-id]", "adm@p35.test"); pg.fill("input[name=password]", "senha-teste-123")
    pg.locator("form button[type=submit]").first.click(); pg.wait_for_timeout(3000)

    # Agenda
    pg.goto(BASE + "/comercial", wait_until="networkidle"); t = pg.inner_text("body")
    record("Agenda mostra as visitas do dia e os botões Nova visita / Visita extra", "Taller Don Ramón" in t and "Oficina da Ana" in t and pg.locator("[data-testid=new-extra]").count() == 1, t[:200])
    record("Aba Relatório no menu do Comercial", pg.locator("nav[aria-label=Comercial] >> text=Relatório").count() == 1)
    pg.screenshot(path=f"{SHOTS}/0-agenda.png", full_page=True)

    # Editar (por engano) e desfazer
    pg.goto(BASE + f"/comercial/visita/{v1}", wait_until="networkidle")
    pg.fill("textarea[name=instructions]", "Texto errado por engano"); pg.fill("input[name=time]", "10:00")
    pg.click("[data-testid=visit-save]"); pg.wait_for_timeout(2500)
    record("Edição gera versão guardada", sql(f"select count(*) from sales_visit_versions where visit_id='{v1}'") == "1")
    pg.reload(wait_until="networkidle")
    pg.click("[data-testid=visit-undo]"); pg.wait_for_timeout(300)
    record("Desfazer pede confirmação e mostra o que volta", "orientações" in pg.inner_text("[data-testid=visit-undo-confirm]"), pg.inner_text("body")[:200])
    pg.screenshot(path=f"{SHOTS}/1-desfazer.png", full_page=True)
    pg.click("[data-testid=visit-undo-yes]"); pg.wait_for_timeout(2500)
    row = sql(f"select instructions || '|' || to_char(scheduled_at at time zone 'America/Asuncion','HH24:MI') from sales_visits where id='{v1}'")
    record("Desfazer volta orientações e horário originais", row == "Mostrar orçamento por link|23:00", row)
    record("Desfazer fica no histórico da visita", sql(f"select count(*) from sales_visit_log where visit_id='{v1}' and action='undone'") == "1")

    # Excluir com confirmação
    pg.goto(BASE + f"/comercial/visita/{v1}", wait_until="networkidle")
    pg.click("[data-testid=visit-delete]"); pg.wait_for_timeout(300)
    record("Excluir pede confirmação antes", pg.locator("[data-testid=visit-delete-confirm]").count() == 1 and sql(f"select deleted_at is null from sales_visits where id='{v1}'") == "t")
    pg.fill("[data-testid=visit-delete-reason]", "Cliente desmarcou")
    pg.screenshot(path=f"{SHOTS}/2-confirmar-exclusao.png", full_page=True)
    pg.click("[data-testid=visit-delete-yes]"); pg.wait_for_timeout(2500)
    record("Exclusão não apaga: marca como excluída com quem e motivo", sql(f"select deleted_by || '|' || delete_reason from sales_visits where id='{v1}'") == "Jean Carlos|Cliente desmarcou")
    pg.goto(BASE + "/comercial", wait_until="networkidle"); t = pg.inner_text("body")
    record("Excluída some da agenda e aparece o link Excluídas", "Taller Don Ramón" not in t and pg.locator("[data-testid=deleted-link]").count() == 1, t[:300])

    # Vendedor não vê a excluída
    q = c.new_page()
    q.goto(BASE + f"/v/{RAW}", wait_until="networkidle")
    record("Vendedor não vê a visita excluída", "Taller Don Ramón" not in q.inner_text("body"))
    q.goto(BASE + f"/v/{RAW}/{v1}", wait_until="networkidle")
    record("Vendedor não abre a visita excluída pelo link direto", "Mostrar orçamento" not in q.inner_text("body"))

    # Restaurar
    pg.goto(BASE + "/comercial/excluidas", wait_until="networkidle")
    record("Tela Excluídas lista a visita com motivo", "Taller Don Ramón" in pg.inner_text("body") and "Cliente desmarcou" in pg.inner_text("body"))
    pg.screenshot(path=f"{SHOTS}/3-excluidas.png", full_page=True)
    pg.click("[data-testid=visit-restore]"); pg.wait_for_timeout(2500)
    record("Restaurar volta a visita para a agenda", sql(f"select deleted_at is null from sales_visits where id='{v1}'") == "t")
    pg.goto(BASE + "/comercial", wait_until="networkidle")
    record("Agenda mostra de novo a visita restaurada", "Taller Don Ramón" in pg.inner_text("body"))

    # Visita realizada excluída continua no histórico e no relatório
    pg.goto(BASE + f"/comercial/visita/{v2}", wait_until="networkidle")
    pg.click("[data-testid=visit-delete]"); pg.wait_for_timeout(300)
    record("Aviso: realizada continua no histórico", "continua no histórico" in pg.inner_text("[data-testid=visit-delete-confirm]"))
    pg.click("[data-testid=visit-delete-yes]"); pg.wait_for_timeout(2500)
    pg.goto(BASE + f"/comercial/negocio/{d2}", wait_until="networkidle"); t = pg.inner_text("body")
    record("Histórico do negócio mantém a visita realizada (marcada Excluída da agenda)", "Gostou do sistema" in t and "Excluída da agenda" in t, t[:400])

    # Visita extra pelo escritório (cliente novo, com valor)
    pg.goto(BASE + "/comercial/visita/extra", wait_until="networkidle")
    pg.select_option("[data-testid=extra-rep]", rep2)
    pg.fill("[data-testid=extra-business]", "Lubricentro Central")
    pg.fill("[data-testid=extra-time]", "00:05")
    pg.locator("label:has-text('TORQ AI') input").check()
    pg.fill("[data-testid=extra-notes]", "Dono chegou na loja, mostramos o TORQ AI e fechou o plano básico.")
    pg.fill("[data-testid=extra-amount]", "150.000"); pg.fill("[data-testid=extra-obs]", "Pagou em dinheiro")
    pg.screenshot(path=f"{SHOTS}/4-visita-extra.png", full_page=True)
    pg.click("[data-testid=extra-save]"); pg.wait_for_timeout(3500)
    ex = sql("select id || '|' || status || '|' || unscheduled || '|' || amount || '|' || coalesce(instructions,'') from sales_visits where business_name='Lubricentro Central'")
    record("Visita extra gravada: realizada, extra, valor e observações", ex.endswith("|done|true|150000|Pagou em dinheiro"), ex)
    record("Abre o detalhe da visita extra", "/comercial/visita/" in pg.url and "Visita extra" in pg.inner_text("body"), pg.url)
    record("Cliente novo entra no funil como Visita realizada", sql("select stage from sales_deals where business_name='Lubricentro Central'") == "visited")
    # Data futura é recusada
    pg.goto(BASE + "/comercial/visita/extra", wait_until="networkidle")
    pg.select_option("[data-testid=extra-rep]", rep2); pg.fill("[data-testid=extra-business]", "Futuro SA")
    pg.evaluate("document.querySelector('[data-testid=extra-date]').removeAttribute('max')")
    pg.fill("[data-testid=extra-date]", (py + datetime.timedelta(days=2)).strftime("%Y-%m-%d"))
    pg.fill("[data-testid=extra-notes]", "x"); pg.click("[data-testid=extra-save]"); pg.wait_for_timeout(2500)
    record("Visita extra com data futura é recusada", "não pode ser futura" in pg.inner_text("body") and sql("select count(*) from sales_deals where business_name='Futuro SA'") == "0")

    # Visita extra pelo vendedor (empresa que já é dele)
    q.goto(BASE + f"/v/{RAW}", wait_until="networkidle")
    record("Vendedor tem o botão Registrar visita extra", q.locator("[data-testid=rep-new-extra]").count() == 1)
    q.click("[data-testid=rep-new-extra]"); q.wait_for_load_state("networkidle")
    q.select_option("[data-testid=extra-deal]", d1)
    q.fill("[data-testid=extra-time]", "00:10")
    q.fill("[data-testid=extra-notes]", "Pasé por el taller y le mostré el presupuesto por WhatsApp.")
    q.screenshot(path=f"{SHOTS}/5-vendedor-extra.png", full_page=True)
    q.click("[data-testid=extra-save]"); q.wait_for_timeout(3500)
    record("Vendedor registra visita extra ligada ao negócio dele", sql(f"select count(*) from sales_visits where deal_id='{d1}' and unscheduled and status='done' and rep_id='{rep}'") == "1")
    record("Negócio Novo contato passa a Visita realizada", sql(f"select stage from sales_deals where id='{d1}'") == "visited")
    # Vendedor não consegue usar empresa de outro vendedor
    q.goto(BASE + f"/v/{RAW}/extra", wait_until="networkidle")
    q.evaluate(f"""() => {{ const s = document.querySelector('[data-testid=extra-deal]'); const o = document.createElement('option'); o.value = '{d3}'; o.text='x'; s.appendChild(o); }}""")
    q.select_option("[data-testid=extra-deal]", d3); q.fill("[data-testid=extra-notes]", "intento"); q.click("[data-testid=extra-save]"); q.wait_for_timeout(2500)
    record("Vendedor não registra visita em empresa de outro vendedor", sql(f"select count(*) from sales_visits where deal_id='{d3}' and unscheduled") == "0")

    # Relatório do dia
    sql(f"update sales_visits set status='done', reported_at=now(), result_notes='Feita' where id='{v3}'")
    pg.goto(BASE + "/comercial/relatorio", wait_until="networkidle")
    s = {k: pg.inner_text(f"[data-testid=stat-{k}]") for k in ["total", "scheduled", "done", "extras"]}
    # agendadas hoje: v1 (pendente), v2 (realizada, excluída), v3 (realizada) = 3; concluídas 2; extras 2; total 4
    record("Relatório: agendados 3, concluídos 2, extras 2, total 4", s == {"total": "4", "scheduled": "3", "done": "2", "extras": "2"}, s)
    t = pg.inner_text("body")
    record("Relatório: histórico dos realizados inclui extras e a realizada excluída", all(x in t for x in ["Lubricentro Central", "Moto Repuestos Sur", "Oficina da Ana"]) and "Gs. 150.000" in t, t[:500])
    record("Relatório por vendedor", pg.locator("[data-testid=report-reps]").count() == 1)
    pg.screenshot(path=f"{SHOTS}/6-relatorio.png", full_page=True)
    pg.goto(BASE + f"/comercial/relatorio?rep={rep2}", wait_until="networkidle")
    s = {k: pg.inner_text(f"[data-testid=stat-{k}]") for k in ["total", "scheduled", "done", "extras"]}
    record("Relatório filtrado por vendedor (Ana: 1 agendado feito + 1 extra)", s == {"total": "2", "scheduled": "1", "done": "1", "extras": "1"}, s)
    pg.goto(BASE + "/comercial/relatorio?v=mes", wait_until="networkidle")
    record("Relatório do mês com tabela por dia", pg.locator("[data-testid=report-days]").count() == 1 and pg.inner_text("[data-testid=stat-total]") == "4")

    # Agenda e funil continuam funcionando
    pg.goto(BASE + "/comercial/funil", wait_until="networkidle")
    record("Funil abre normalmente", "Moto Repuestos Sur" in pg.inner_text("body") or "Funil" in pg.inner_text("body"))
    pg.goto(BASE + "/comercial/retornos", wait_until="networkidle")
    record("Retornos abre normalmente", "Retornos pendentes" in pg.inner_text("body"))
    b.close()

ok = sum(1 for _, x in RES if x)
print(f"\n{ok}/{len(RES)} verificações OK")
sys.exit(0 if ok == len(RES) else 1)
