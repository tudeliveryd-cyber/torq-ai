// Resumo do mês e comissão dos vendedores do Painel Araújo Tech.
// Uso: npx tsx --conditions=react-server --tsconfig tsconfig.json tests/unit/resumo.test.mts
const { monthSummary, commissions, monthOfInstant } = await import("../../lib/sales-summary");

let ok = 0;
let total = 0;
function check(name: string, got: unknown, want: unknown) {
  total++;
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (pass) ok++;
  console.log(`${pass ? "PASS" : "FAIL"} ${name}${pass ? "" : ` → veio ${JSON.stringify(got)}, esperado ${JSON.stringify(want)}`}`);
}
const base = { contact_name: null, contact_phone: null, city: null, plan: null, deal_id: null, visit_id: null, notes: null, created_at: "2026-10-01", grace_days: 5, blocked_at: null, demo: false, status: "active" };
const C = (id: string, sys: string, amount: number, extra: Record<string, unknown> = {}) => ({ ...base, id, business_name: id, product_id: sys, amount, start_date: "2026-10-01", due_day: 10, rep_id: null, ...extra }) as never;
const clients = [
  C("a", "torq", 200000, { rep_id: "r1" }),             // pagou out e nov
  C("b", "torq", 100000, { rep_id: "r1" }),             // pagou só out: novembro atrasado
  C("c", "vitrix", 50000, { rep_id: "r2", start_date: "2026-11-05", due_day: 5 }), // novo em novembro, pagou nov
  C("d", "vitrix", 70000, { status: "canceled" }),
  C("e", "vitrix", 90000, { demo: true }),
];
const pays = [
  { client_id: "a", period: "2026-10-01", amount: 200000, paid_at: "2026-10-09T15:00:00Z" },
  { client_id: "a", period: "2026-11-01", amount: 200000, paid_at: "2026-11-10T15:00:00Z" },
  { client_id: "b", period: "2026-10-01", amount: 100000, paid_at: "2026-10-10T15:00:00Z" },
  { client_id: "c", period: "2026-11-01", amount: 0, paid_at: "2026-11-30T23:30:00Z" }, // 20:30 em Assunção: novembro; valor 0 = do cliente
  { client_id: "e", period: "2026-11-01", amount: 90000, paid_at: "2026-11-10T15:00:00Z" },
];
check("fuso de Assunção", [monthOfInstant("2026-12-01T02:00:00Z"), monthOfInstant("2026-12-01T04:00:00Z")], ["2026-11", "2026-12"]);
const s = monthSummary(clients, pays, "2026-11-20", "2026-11", (c: { product_id: string }) => c.product_id);
check("total: ativos, receita mensal, recebido, em atraso", [s.total.active, s.total.mrr, s.total.received, s.total.overdue, s.total.overdueCount], [3, 350000, 250000, 100000, 1]);
check("por sistema", s.rows.map((r) => [r.sys, r.active, r.mrr, r.received, r.overdue, r.newCount]), [["torq", 2, 300000, 200000, 100000, 0], ["vitrix", 1, 50000, 50000, 0, 1]]);
check("demo fica de fora", s.rows.some((r) => r.received === 140000), false);

const cfg = (mode: "recurring" | "first" | "fixed") => ({ mode, pct: 10, fixed: 100000 });
const by = (l: { rep_id: string; amount: number }[]) => Object.fromEntries(l.map((x) => [x.rep_id, x.amount]));
check("recorrente: 10% de cada mensalidade paga no mês", by(commissions(clients, pays, "2026-11", cfg("recurring"), [])), { r1: 20000, r2: 5000 });
check("só 1º mês: só o primeiro pagamento conta", by(commissions(clients, pays, "2026-11", cfg("first"), [])), { r1: 0, r2: 5000 });
check("valor fixo por cliente novo", by(commissions(clients, pays, "2026-11", cfg("fixed"), [])), { r1: 0, r2: 100000 });
check("outubro: dois clientes novos do r1", by(commissions(clients, pays, "2026-10", cfg("first"), [])), { r1: 30000 });
check("regra própria do vendedor vale no lugar da geral", by(commissions(clients, pays, "2026-11", cfg("recurring"), [{ rep_id: "r1", pct: 15, fixed: null }])), { r1: 30000, r2: 5000 });

console.log(`\n${ok}/${total} ok`);
if (ok !== total) process.exit(1);
