// Fechamento: hoje a mensalidade; os dias até o dia escolhido vão junto com a 1ª mensalidade.
const { closingPlan, extraLabel, addMonths, amountFor } = await import("../../lib/closing");
let ok = 0, total = 0;
function check(name: string, got: unknown, want: unknown) {
  total++;
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (pass) ok++;
  console.log(`${pass ? "PASS" : "FAIL"} ${name}${pass ? "" : ` → veio ${JSON.stringify(got)}, esperado ${JSON.stringify(want)}`}`);
}
check("Entrou 01/12, quer dia 10: em 10/01 mensalidade + 9 dias", closingPlan("2026-12-01", 10, 450000), { firstDue: "2027-01-10", paidUntil: "2027-01-01", extraDays: 9, extra: 135000, firstCharge: 585000 });
check("Entrou 08/12, quer dia 5: em 05/01 mensalidade − 3 dias", closingPlan("2026-12-08", 5, 300000), { firstDue: "2027-01-05", paidUntil: "2027-01-08", extraDays: -3, extra: -30000, firstCharge: 270000 });
check("Mesmo dia: só a mensalidade", closingPlan("2026-12-02", 2, 300000), { firstDue: "2027-01-02", paidUntil: "2027-01-02", extraDays: 0, extra: 0, firstCharge: 300000 });
check("Entrou 01/12, quer dia 28: desconta 4 dias em 28/12", closingPlan("2026-12-01", 28, 300000), { firstDue: "2026-12-28", paidUntil: "2027-01-01", extraDays: -4, extra: -40000, firstCharge: 260000 });
check("Entrou 20/12, quer dia 5: o mais perto é 05/01 (− 15 dias)", [closingPlan("2026-12-20", 5, 300000).firstDue, closingPlan("2026-12-20", 5, 300000).extraDays], ["2027-01-05", -15]);
check("Fim de janeiro: entrou 31/01, quer dia 10", closingPlan("2027-01-31", 10, 300000), { firstDue: "2027-03-10", paidUntil: "2027-02-28", extraDays: 10, extra: 100000, firstCharge: 400000 });
check("Arredonda para mil", closingPlan("2026-12-01", 8, 250000).extra, 58000);
check("Sem valor: nada a mais", closingPlan("2026-12-01", 10, 0).extra, 0);
check("Texto", [extraLabel(9), extraLabel(-3), extraLabel(1), extraLabel(0)], ["+ 9 dias", "− 3 dias", "+ 1 dia", ""]);
check("Somar meses no fim do mês", [addMonths("2027-01-31", 1), addMonths("2026-12-15", 2)], ["2027-02-28", "2027-02-15"]);
const c = { amount: 450000, first_due: "2027-01-10", first_extra: 135000 };
check("Valor do mês: a mais só no 1º vencimento", [amountFor(c, "2027-01-01"), amountFor(c, "2027-02-01"), amountFor({ amount: 450000 }, "2027-01-01"), amountFor({ amount: 100, first_due: "2027-01-10", first_extra: -500 }, "2027-01-01")], [585000, 450000, 450000, 0]);
console.log(`\n${ok}/${total} ok`);
if (ok !== total) process.exit(1);
