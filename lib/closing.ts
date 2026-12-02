/*
 * Cobrança no fechamento (Painel Araújo Tech): o cliente paga no dia em que fecha e escolhe o dia
 * de vencimento. Cobra-se de uma vez o mês cheio mais os dias até o dia escolhido; depois vence
 * sempre nesse dia. Se o dia escolhido está a 15 dias ou mais, cobra só os dias até ele.
 * Ex.: fecha 01/12, quer dia 10, Gs. 300.000 → hoje 390.000 (1 mês + 9 dias), próximo 10/01.
 */

const iso = (d: Date) => d.toISOString().slice(0, 10);
const at = (s: string) => new Date(`${s}T12:00:00Z`);
const dayDiff = (a: string, b: string) => Math.round((at(b).getTime() - at(a).getTime()) / 864e5);

/** Mesmo dia do mês, `n` meses depois (dia 31 vira o último dia do mês, se precisar). */
export function addMonths(date: string, n: number) {
  const d = at(date);
  const y = d.getUTCFullYear(), m = d.getUTCMonth() + n, day = d.getUTCDate();
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return iso(new Date(Date.UTC(y, m, Math.min(day, last), 12)));
}

export const MIN_DAYS_TO_DUE = 15;

export function closingCharge(today: string, dueDay: number, monthly: number) {
  const day = Math.max(1, Math.min(28, Math.round(dueDay)));
  let next = `${today.slice(0, 8)}${String(day).padStart(2, "0")}`;
  while (dayDiff(today, next) < MIN_DAYS_TO_DUE) next = addMonths(next, 1);
  let months = 0;
  while (addMonths(today, months + 1) <= next) months++;
  const extraDays = dayDiff(addMonths(today, months), next);
  const raw = monthly * months + (monthly / 30) * extraDays;
  const charge = monthly > 0 ? Math.round(raw / 1000) * 1000 : 0;
  return { firstDue: next, months, extraDays, charge };
}

/** "1 mês + 9 dias", "28 dias", "2 meses". */
export function closingLabel(c: { months: number; extraDays: number }) {
  const m = c.months ? `${c.months} ${c.months === 1 ? "mês" : "meses"}` : "";
  const d = c.extraDays ? `${c.extraDays} ${c.extraDays === 1 ? "dia" : "dias"}` : "";
  return [m, d].filter(Boolean).join(" + ") || "0 dias";
}
