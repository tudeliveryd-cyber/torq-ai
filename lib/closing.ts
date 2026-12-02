/* Cobrança no fechamento (Painel Araújo Tech): o cliente paga a mensalidade no dia em que fecha e escolhe o dia de vencimento. */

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

/**
 * Fechamento: hoje o cliente paga a mensalidade, que cobre até o mesmo dia do mês que vem.
 * O 1º vencimento é o dia escolhido mais perto disso, e a diferença de dias vai junto com a 1ª mensalidade
 * (a mais se o dia cai depois, a menos se cai antes). Ex.: entrou 01/12, quer dia 10, Gs. 450.000 →
 * hoje 450.000; em 10/01, 450.000 + 9 dias (135.000) = 585.000; depois sempre 450.000 no dia 10.
 */
export function closingPlan(today: string, dueDay: number, monthly: number) {
  const day = Math.max(1, Math.min(28, Math.round(dueDay)));
  const paidUntil = addMonths(today, 1);
  const base = `${paidUntil.slice(0, 8)}${String(day).padStart(2, "0")}`;
  const options = [addMonths(base, -1), base, addMonths(base, 1)].map((d) => ({ d, diff: dayDiff(paidUntil, d) }));
  // o mais perto; empate fica com o que cai depois, para não descontar demais
  const pick = [...options].sort((a, b) => Math.abs(a.diff) - Math.abs(b.diff) || b.diff - a.diff)[0];
  const extra = monthly > 0 ? Math.round(((monthly / 30) * pick.diff) / 1000) * 1000 : 0;
  return { firstDue: pick.d, paidUntil, extraDays: pick.diff, extra, firstCharge: Math.max(0, monthly + extra) };
}

/** Valor a cobrar num mês: a mensalidade e, no mês do 1º vencimento, os dias a mais (ou a menos) — migração 32. */
export function amountFor(c: { amount: number | string; first_due?: string | null; first_extra?: number | string | null }, period: string) {
  const base = Number(c.amount) || 0;
  const fd = c.first_due ? String(c.first_due).slice(0, 7) : null;
  const extra = Number(c.first_extra) || 0;
  return fd && extra && String(period).slice(0, 7) === fd ? Math.max(0, base + extra) : base;
}

/** "+ 9 dias", "− 3 dias", "" (dia certo). */
export function extraLabel(days: number) {
  if (!days) return "";
  const n = Math.abs(days);
  return `${days > 0 ? "+" : "−"} ${n} ${n === 1 ? "dia" : "dias"}`;
}
