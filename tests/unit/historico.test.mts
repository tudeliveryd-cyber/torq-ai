// Histórico por mensalidade, comissão por pagamento e banner da Capa do mesmo negócio (Painel Araújo Tech).
// Uso: npx tsx --conditions=react-server --tsconfig tsconfig.json tests/unit/historico.test.mts
const { monthlyLedger } = await import("../../lib/sales");
const { commissionByPayment, commissions } = await import("../../lib/sales-summary");
const { adOfBusiness } = await import("../../lib/connectors/central");

let ok = 0;
let total = 0;
function check(name: string, got: unknown, want: unknown) {
  total++;
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (pass) ok++;
  console.log(`${pass ? "PASS" : "FAIL"} ${name}${pass ? "" : ` → veio ${JSON.stringify(got)}, esperado ${JSON.stringify(want)}`}`);
}

// Fechou em 20/10 com vencimento todo dia 5: mensalidade cheia no fechamento (out), 1º vencimento 05/11 com os dias a mais.
const cli = { start_date: "2026-10-20", due_day: 5, amount: 300000, first_due: "2026-11-05", first_extra: 150000 };
const pays = [
  { period: "2026-10-01", amount: 300000, paid_at: "2026-10-20T14:00:00Z", note: "fechamento" },
  { period: "2026-11-01", amount: 450000, paid_at: "2026-11-05T14:00:00Z" },
];
const L = monthlyLedger(cli, pays, "2026-12-08");
check("um mês por linha, do mais novo ao mais velho", L.map((r) => r.period), ["2026-12-01", "2026-11-01", "2026-10-01"]);
check("vencimentos", L.map((r) => r.due), ["2026-12-05", "2026-11-05", "2026-10-20"]);
check("valores (1º vencimento com os dias a mais)", L.map((r) => r.amount), [300000, 450000, 300000]);
check("situação: dezembro atrasado, os outros pagos", L.map((r) => r.status), ["late", "paid", "paid"]);
check("data do pagamento", L[1].paidAt, "2026-11-05T14:00:00Z");
check("antes do vencimento fica pendente", monthlyLedger(cli, pays, "2026-12-03")[0].status, "pending");
check("cliente em teste não gera mensalidade", monthlyLedger({ ...cli, trial_until: "2026-12-30" }, [], "2026-12-08"), []);
check("sem 1º vencimento: começa no 1º dia de vencimento depois do início", monthlyLedger({ start_date: "2026-10-20", due_day: 5, amount: 100 }, [], "2026-12-08").map((r) => [r.period, r.due]), [["2026-12-01", "2026-12-05"], ["2026-11-01", "2026-11-05"]]);

// Comissão de cada mensalidade (mesma regra do Resumo, sem contar duas vezes)
const clients = [
  { id: "a", rep_id: "r1", demo: false, amount: 300000 },
  { id: "b", rep_id: null, demo: false, amount: 100000 }, // venda direta da empresa
  { id: "c", rep_id: "r2", demo: true, amount: 100000 },
] as never[];
const P = [
  { client_id: "a", period: "2026-10-01", amount: 300000, paid_at: "2026-10-20T14:00:00Z" },
  { client_id: "a", period: "2026-11-01", amount: 450000, paid_at: "2026-11-05T14:00:00Z" },
  { client_id: "b", period: "2026-11-01", amount: 100000, paid_at: "2026-11-05T14:00:00Z" },
  { client_id: "c", period: "2026-11-01", amount: 100000, paid_at: "2026-11-05T14:00:00Z" },
];
const rules = [{ rep_id: "r1", pct: 80, fixed: null }];
const m = commissionByPayment(clients, P, { mode: "recurring", pct: 10, fixed: 0 }, rules);
check("80% do sócio vendedor em cada mensalidade", [m.get("a|2026-10-01")?.value, m.get("a|2026-11-01")?.value], [240000, 360000]);
check("venda direta e demonstração não geram comissão", [m.has("b|2026-11-01"), m.has("c|2026-11-01")], [false, false]);
const sum = [...m.values()].filter((x) => x.month === "2026-11").reduce((t, x) => t + x.value, 0);
check("bate com o Resumo do mês", sum, commissions(clients, P, "2026-11", { mode: "recurring", pct: 10, fixed: 0 }, rules).reduce((t, x) => t + x.amount, 0));
const f = commissionByPayment(clients, P, { mode: "first", pct: 10, fixed: 0 }, []);
check("só 1º mês: só a primeira mensalidade", [f.get("a|2026-10-01")?.value, f.get("a|2026-11-01")?.value], [30000, 0]);

// Banner da Capa do mesmo negócio
check("banner com o nome no título", adOfBusiness({ t: "Confiança MS - Materiais", u: "" }, "Confianca MS", "g123"), true);
check("banner com link para a ficha", adOfBusiness({ t: "Promoção", u: "https://guia.app/#g123abc" }, "Loja X", "g123abc"), true);
check("banner com link para a bio", adOfBusiness({ t: "Oferta", u: "https://araujotechsistemas.com/l/loja-x-ab12" }, "Loja X", "zz"), true);
check("banner de outro negócio fica", adOfBusiness({ t: "Loja Xavier", u: "https://araujotechsistemas.com/l/loja-xavier" }, "Loja X", "zz"), false);
check("nome curto não pega pedaço de outro título", adOfBusiness({ t: "Bar do Zé", u: "" }, "Bar", "zz"), false);

console.log(`\n${ok}/${total} ok`);
if (ok !== total) process.exit(1);
