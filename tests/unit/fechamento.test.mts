// Cobrança no fechamento: mês cheio + dias até o dia escolhido (ou só os dias, se faltam 15 ou mais).
const { closingCharge, closingLabel, addMonths } = await import("../../lib/closing");
let ok = 0, total = 0;
function check(name: string, got: unknown, want: unknown) {
  total++;
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (pass) ok++;
  console.log(`${pass ? "PASS" : "FAIL"} ${name}${pass ? "" : ` → veio ${JSON.stringify(got)}, esperado ${JSON.stringify(want)}`}`);
}
check("Fecha dia 1º, quer dia 10: 1 mês + 9 dias, pago até 10/01", closingCharge("2026-12-01", 10, 300000), { firstDue: "2027-01-10", months: 1, extraDays: 9, charge: 390000 });
check("Fecha dia 8, quer dia 5: só os 28 dias até 05/01", closingCharge("2026-12-08", 5, 300000), { firstDue: "2027-01-05", months: 0, extraDays: 28, charge: 280000 });
check("Fecha dia 2, quer dia 2: um mês cheio", closingCharge("2026-12-02", 2, 300000), { firstDue: "2027-01-02", months: 1, extraDays: 0, charge: 300000 });
check("Fecha dia 20, quer dia 5 (15 dias): só os 16 dias", closingCharge("2026-12-20", 5, 300000), { firstDue: "2027-01-05", months: 0, extraDays: 16, charge: 160000 });
check("Fecha dia 25, quer dia 5 (11 dias): 1 mês + 11 dias", closingCharge("2026-12-25", 5, 300000), { firstDue: "2027-02-05", months: 1, extraDays: 11, charge: 410000 });
check("Fevereiro: fecha 31/01, quer dia 10", closingCharge("2027-01-31", 10, 300000), { firstDue: "2027-03-10", months: 1, extraDays: 10, charge: 400000 });
check("Arredonda para mil", closingCharge("2026-12-01", 8, 250000).charge, 308000);
check("Sem valor: cobra zero", closingCharge("2026-12-01", 10, 0).charge, 0);
check("Dia fora de 1–28 vira 28", closingCharge("2026-12-01", 31, 300000).firstDue, "2026-12-28");
check("Texto", [closingLabel({ months: 1, extraDays: 9 }), closingLabel({ months: 0, extraDays: 1 }), closingLabel({ months: 2, extraDays: 0 })], ["1 mês + 9 dias", "1 dia", "2 meses"]);
check("Somar meses no fim do mês", [addMonths("2027-01-31", 1), addMonths("2026-12-15", 2)], ["2027-02-28", "2027-02-15"]);
console.log(`\n${ok}/${total} ok`);
if (ok !== total) process.exit(1);
