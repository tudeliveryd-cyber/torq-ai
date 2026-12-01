// Situação de cobrança dos clientes do Comercial (vencimento, tolerância, para bloquear, bloqueado).
// Uso: npx tsx --conditions=react-server --tsconfig tsconfig.json tests/unit/cobranca.test.mts
const { billingStatus, chargeStage } = await import("../../lib/sales");

let ok = 0;
let total = 0;
function check(name: string, got: unknown, want: unknown) {
  total++;
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (pass) ok++;
  console.log(`${pass ? "PASS" : "FAIL"} ${name}${pass ? "" : ` → veio ${JSON.stringify(got)}, esperado ${JSON.stringify(want)}`}`);
}

const c = { start_date: "2026-10-01", due_day: 10, status: "active" as const, grace_days: 5, blocked_at: null };
const stage = (today: string, paid: string[] = [], extra: Partial<typeof c> | Record<string, unknown> = {}) => {
  const x = { ...c, ...extra };
  return chargeStage(x as typeof c, billingStatus(x, new Set(paid), today).days);
};
const pagos = ["2026-10-01", "2026-11-01"];

check("Em dia (mais de 7 dias para vencer)", stage("2026-11-25", pagos).stage, "ok");
check("Vence em breve (até 7 dias)", stage("2026-12-04", pagos).stage, "soon");
check("Vence hoje conta como em breve", stage("2026-12-10", pagos).stage, "soon");
check("1 dia de atraso: tolerância dia 1 de 5", stage("2026-12-11", pagos), { stage: "grace", late: 1, grace: 5 });
check("5 dias de atraso: último dia de tolerância", stage("2026-12-15", pagos).stage, "grace");
check("6 dias de atraso: para bloquear", stage("2026-12-16", pagos), { stage: "to_block", late: 6, grace: 5 });
check("Tolerância de 3 dias: 4 de atraso já é para bloquear", stage("2026-12-14", pagos, { grace_days: 3 }).stage, "to_block");
check("Sem tolerância informada usa 5", stage("2026-12-15", pagos, { grace_days: null }).stage, "grace");
check("Tolerância zero: 1 dia de atraso já é para bloquear", stage("2026-12-11", pagos, { grace_days: 0 }).stage, "to_block");
check("Bloqueado aparece como bloqueado", stage("2026-12-20", pagos, { blocked_at: "2026-12-16T12:00:00Z" }).stage, "blocked");
check("Pausado não entra na cobrança", stage("2026-12-20", pagos, { status: "paused" }).stage, "inactive");
check("Pagou dezembro: volta a ficar em dia", stage("2026-12-20", [...pagos, "2026-12-01"]).stage, "ok");
check("Deve outubro (meses em aberto): para bloquear", stage("2026-12-01", []).stage, "to_block");

console.log(`\n${ok}/${total} verificações passaram`);
if (ok !== total) process.exit(1);
