// Conectores do Comercial: primeiro vencimento, cliente vindo da Central e cliente novo no Comercial.
// Uso: npx tsx --conditions=react-server --tsconfig tsconfig.json tests/unit/conectores.test.mts
const { billingStatus, chargeStage } = await import("../../lib/sales");
const { mapCentral, mapGdirPaid } = await import("../../lib/connectors/central");
const { newClientRow, nextDueFromDay } = await import("../../lib/connectors/sync");

let ok = 0;
let total = 0;
function check(name: string, got: unknown, want: unknown) {
  total++;
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (pass) ok++;
  console.log(`${pass ? "PASS" : "FAIL"} ${name}${pass ? "" : ` → veio ${JSON.stringify(got)}, esperado ${JSON.stringify(want)}`}`);
}

// Dias grátis: fechou dia 2, vence todo dia 5, primeiro vencimento só em 05/01
const c = { start_date: "2026-12-02", due_day: 5, first_due: "2027-01-05" };
check("Com primeiro vencimento: dezembro não é cobrado", billingStatus(c, new Set(), "2026-12-06").due, "2027-01-05");
check("Sem primeiro vencimento: vence 05/12", billingStatus({ ...c, first_due: null }, new Set(), "2026-12-03").due, "2026-12-05");
check("Depois do 1º pago, segue todo dia 5", billingStatus(c, new Set(["2027-01-01"]), "2027-01-20").due, "2027-02-05");
check("Primeiro vencimento num dia diferente do dia fixo", billingStatus({ start_date: "2026-12-01", due_day: 5, first_due: "2026-12-20" }, new Set(["2026-12-01"]), "2026-12-21").due, "2027-01-05");
check("Atraso conta a partir do primeiro vencimento", chargeStage({ status: "active", grace_days: 5, blocked_at: null }, billingStatus(c, new Set(), "2027-01-12").days).stage, "to_block");

// Central: cliente da Guía com plano anual e sem nunca levar senha
const plans = [{ id: "gu-rec", n: "Recomendado", price: 1200000, per: "ano" }, { id: "basico", n: "Básico", price: 150000 }];
const g = mapCentral({ id: "guia-bom-corte", sys: "guia", name: "Bom Corte", plan: "gu-rec", contact: "Ana", wa: "0982 111 222", created: "2026-11-03T10:00:00Z", due: "2026-12-03", status: "ativo", ...({ pass: "123456", user: "bomcorte" } as object) }, plans);
check("Guía vira conector guia", g?.connector, "guia");
check("Plano anual vira valor mensal", g?.amount, 100000);
check("Nome do plano", g?.plan, "Recomendado");
check("Nunca leva usuário ou senha", JSON.stringify(g).includes("123456") || JSON.stringify(g).includes("bomcorte\""), false);
check("Sem sys é Vitrix", mapCentral({ id: "loja", name: "Loja", plan: "basico" }, plans)?.connector, "vitrix");
check("Preço travado vence o do plano", mapCentral({ id: "loja", name: "Loja", plan: "basico", lockPrice: 90000 }, plans)?.amount, 90000);
check("Exemplos da Central ficam de fora", mapCentral({ id: "x", name: "Exemplo", ex: true }, plans), null);
check("Suspenso na Central", mapCentral({ id: "s", name: "Sus", status: "suspenso" }, plans)?.suspended, true);

// Cliente novo no Comercial
const row = newClientRow({ ...g!, registeredAt: "2026-06-01T10:00:00Z" }, "p1", "2026-12-01");
check("Cobrança começa no vencimento em aberto do sistema", [row.first_due, row.due_day, row.needs_review], ["2026-12-03", 3, true]);
check("Cadastrado há meses não fica com meses atrasados", billingStatus(row, new Set(), "2026-12-01").openMonths, 0);
check("Sem vencimento no sistema: próximo dia do cadastro", newClientRow({ ...g!, nextDue: null, registeredAt: "2026-06-25T10:00:00Z" }, null, "2026-12-01").first_due, "2026-12-25");
check("Dia que já passou vai para o mês seguinte", nextDueFromDay(1, "2026-12-02"), "2027-01-01");
const sus = newClientRow({ ...g!, suspended: true }, null, "2026-12-01") as Record<string, unknown>;
check("Suspenso no sistema já chega bloqueado", typeof sus.blocked_at === "string" && sus.block_reason === "Já estava suspenso no sistema", true);

// Em teste (migração 33): fora da cobrança, dos lembretes e do bloqueio
check("Em teste: não entra na cobrança mesmo vencido", chargeStage({ status: "active", grace_days: 5, blocked_at: null, trial_until: "2026-12-09" }, -20).stage, "trial");
check("Bloqueado continua bloqueado mesmo em teste", chargeStage({ status: "active", grace_days: 5, blocked_at: "2026-12-01T00:00:00Z", trial_until: "2026-12-09" }, -20).stage, "blocked");
const tr = mapCentral({ id: "agenda-sala", sys: "agenda", name: "Salão Teste", plan: "basico", due: "2026-12-09", status: "ativo", trial: 7 }, plans);
check("Central: cliente em teste vem marcado", [tr?.trial, mapCentral({ id: "x", name: "X", plan: "basico" }, plans)?.trial], [true, false]);
const trRow = newClientRow(tr!, null, "2026-12-02") as Record<string, unknown>;
check("Cliente em teste da Central entra como teste, sem pedir para confirmar o valor", [trRow.trial_until, trRow.needs_review], ["2026-12-09", false]);
check("Cliente normal da Central não vem em teste", (newClientRow(g!, null, "2026-12-01") as Record<string, unknown>).trial_until, undefined);

// Fichas pagas da Guía feitas pelo Registro rápido (sem cadastro de cobrança na Central)
const gplans = [{ id: "gp", n: "Presencia", price: 200000, sys: "guia" }, { id: "gr", n: "Recomendado", price: 400000, sys: "guia" }, { id: "gpo", n: "Portada", price: 750000, sys: "guia" }];
const gdir = [
  { id: "abc123", n: "Confiança MS", pr: true, rc: true, wa: "595981000111", cmAt: "2026-11-20T10:00:00Z" },
  { id: "d2", n: "Bom Corte", pr: true }, { id: "d3", n: "Grátis", qk: true }, { id: "d4", n: "Aliado", td: true }, { id: "d5", n: "Capa Loja", pr: true, rc: true, po: true },
];
const gq = mapGdirPaid(gdir, gplans, ["Bom  Corte"]);
check("Guía: só as fichas pagas sem cadastro de cobrança", gq.map((x) => x.name), ["Confiança MS", "Capa Loja"]);
check("Guía: plano e valor pela ficha", [gq[0].plan, gq[0].amount, gq[1].plan, gq[1].amount], ["Recomendado", 400000, "Capa", 750000]);
check("Guía: id e ficha ligados", [gq[0].externalId, gq[0].linkRef, gq[0].phone, gq[0].registeredAt], ["gdir-abc123", "abc123", "595981000111", "2026-11-20T10:00:00.000Z"]);
const gqRow = newClientRow(gq[0], null, "2026-12-03") as Record<string, unknown>;
check("Guía: entra pedindo para confirmar o valor e o vencimento", [gqRow.needs_review, gqRow.link_ref, gqRow.source, gqRow.amount], [true, "abc123", "guia", 400000]);

console.log(`\n${ok}/${total} verificações passaram`);
if (ok !== total) process.exit(1);
