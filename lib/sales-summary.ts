import { amountFor, billingStatus, chargeStage, type SalesClient } from "@/lib/sales";

/** Pagamento como vem do banco (amount 0 = usa o valor do cliente). */
export interface PayRow { client_id: string; period: string; amount: number | string; paid_at: string }
export type CommissionMode = "recurring" | "first" | "fixed";
export interface CommissionCfg { mode: CommissionMode; pct: number; fixed: number }
export interface RepRule { rep_id: string; pct: number | null; fixed: number | null }

/** Mês (AAAA-MM) de um instante, no fuso de Assunção (UTC-3). */
export const monthOfInstant = (iso: string) => new Date(Date.parse(iso) - 3 * 3600e3).toISOString().slice(0, 7);

/**
 * Resumo do mês do Painel Araújo Tech: receita mensal dos ativos, recebido no mês, em atraso
 * (meses vencidos sem pagamento) e os mesmos números por sistema.
 */
export function monthSummary(clients: SalesClient[], pays: PayRow[], today: string, month: string, sysOf: (c: SalesClient) => string) {
  const paidBy = new Map<string, Set<string>>();
  for (const p of pays) (paidBy.get(p.client_id) ?? paidBy.set(p.client_id, new Set()).get(p.client_id)!).add(String(p.period).slice(0, 10));
  const byId = new Map(clients.map((c) => [c.id, c]));
  type Row = { sys: string; active: number; mrr: number; overdue: number; overdueCount: number; blocked: number; received: number; newCount: number };
  const rows = new Map<string, Row>();
  const row = (sys: string) => rows.get(sys) ?? rows.set(sys, { sys, active: 0, mrr: 0, overdue: 0, overdueCount: 0, blocked: 0, received: 0, newCount: 0 }).get(sys)!;
  for (const c of clients) {
    if (c.demo || c.own_install) continue;
    const r = row(sysOf(c));
    if (String(c.start_date).slice(0, 7) === month || String(c.registered_at ?? "").slice(0, 7) === month) r.newCount++;
    if (c.status !== "active" || c.trial_until) continue;
    r.active++;
    r.mrr += Number(c.amount) || 0;
    const st = billingStatus(c, paidBy.get(c.id) ?? new Set(), today);
    const stage = chargeStage(c, st.days).stage;
    if (stage === "blocked") r.blocked++;
    if (st.days < 0 && st.openMonths > 0 && !c.needs_review) {
      // o 1º mês em aberto pode ter os dias a mais do fechamento (first_extra)
      r.overdue += st.openMonths * (Number(c.amount) || 0) + (amountFor(c, st.period) - (Number(c.amount) || 0));
      r.overdueCount++;
    }
  }
  for (const p of pays) {
    const c = byId.get(p.client_id);
    if (!c || c.demo || c.own_install || monthOfInstant(p.paid_at) !== month) continue;
    row(sysOf(c)).received += Number(p.amount) || Number(c.amount) || 0;
  }
  const list = [...rows.values()].filter((r) => r.active || r.received || r.newCount).sort((a, b) => b.mrr - a.mrr || a.sys.localeCompare(b.sys));
  const total = list.reduce((t, r) => ({ ...t, active: t.active + r.active, mrr: t.mrr + r.mrr, overdue: t.overdue + r.overdue, overdueCount: t.overdueCount + r.overdueCount, blocked: t.blocked + r.blocked, received: t.received + r.received, newCount: t.newCount + r.newCount }), { sys: "Total", active: 0, mrr: 0, overdue: 0, overdueCount: 0, blocked: 0, received: 0, newCount: 0 });
  return { rows: list, total };
}

/**
 * Comissão de cada vendedor no mês, pelos pagamentos recebidos no mês (fuso de Assunção):
 * - recurring: porcentagem de toda mensalidade paga dos clientes dele;
 * - first: porcentagem só do primeiro pagamento de cada cliente;
 * - fixed: valor fixo por cliente novo (no primeiro pagamento).
 * A regra própria do vendedor, se houver, vale no lugar da geral.
 */
export function commissions(clients: SalesClient[], pays: PayRow[], month: string, cfg: CommissionCfg, rules: RepRule[]) {
  const byId = new Map(clients.map((c) => [c.id, c]));
  const ruleOf = new Map(rules.map((r) => [r.rep_id, r]));
  // Primeiro pagamento de cada cliente (menor mês pago)
  const firstPeriod = new Map<string, string>();
  for (const p of pays) {
    const per = String(p.period).slice(0, 10);
    const cur = firstPeriod.get(p.client_id);
    if (!cur || per < cur) firstPeriod.set(p.client_id, per);
  }
  const out = new Map<string, { rep_id: string; base: number; payments: number; newClients: number; amount: number; pct: number; fixed: number }>();
  for (const p of pays) {
    const c = byId.get(p.client_id);
    if (!c || c.demo || c.own_install || !c.rep_id || monthOfInstant(p.paid_at) !== month) continue;
    const rule = ruleOf.get(c.rep_id);
    const pct = rule?.pct ?? cfg.pct;
    const fixed = rule?.fixed ?? cfg.fixed;
    const o = out.get(c.rep_id) ?? out.set(c.rep_id, { rep_id: c.rep_id, base: 0, payments: 0, newClients: 0, amount: 0, pct, fixed }).get(c.rep_id)!;
    const value = Number(p.amount) || Number(c.amount) || 0;
    const isFirst = firstPeriod.get(p.client_id) === String(p.period).slice(0, 10);
    o.payments++;
    if (isFirst) o.newClients++;
    if (cfg.mode === "recurring") { o.base += value; o.amount += (value * pct) / 100; }
    else if (cfg.mode === "first") { if (isFirst) { o.base += value; o.amount += (value * pct) / 100; } }
    else if (isFirst) { o.base += value; o.amount += fixed; }
  }
  return [...out.values()].map((o) => ({ ...o, amount: Math.round(o.amount) }));
}

/**
 * Comissão de cada mensalidade paga (mesma regra do Resumo): chave `${client_id}|${period}`.
 * Só conta clientes com vendedor; cada mensalidade conta uma vez (o banco não deixa pagar o mesmo mês duas vezes).
 */
export function commissionByPayment(clients: Pick<SalesClient, "id" | "rep_id" | "demo" | "amount" | "own_install">[], pays: PayRow[], cfg: CommissionCfg, rules: RepRule[]) {
  const byId = new Map(clients.map((c) => [c.id, c]));
  const ruleOf = new Map(rules.map((r) => [r.rep_id, r]));
  const firstPeriod = new Map<string, string>();
  for (const p of pays) {
    const per = String(p.period).slice(0, 10);
    const cur = firstPeriod.get(p.client_id);
    if (!cur || per < cur) firstPeriod.set(p.client_id, per);
  }
  const out = new Map<string, { rep_id: string; value: number; month: string }>();
  for (const p of pays) {
    const c = byId.get(p.client_id);
    if (!c || c.demo || c.own_install || !c.rep_id) continue;
    const rule = ruleOf.get(c.rep_id);
    const pct = rule?.pct ?? cfg.pct;
    const fixed = rule?.fixed ?? cfg.fixed;
    const value = Number(p.amount) || Number(c.amount) || 0;
    const per = String(p.period).slice(0, 10);
    const isFirst = firstPeriod.get(p.client_id) === per;
    const com = cfg.mode === "recurring" ? (value * pct) / 100 : cfg.mode === "first" ? (isFirst ? (value * pct) / 100 : 0) : isFirst ? fixed : 0;
    out.set(`${p.client_id}|${per}`, { rep_id: c.rep_id, value: Math.round(com), month: monthOfInstant(p.paid_at) });
  }
  return out;
}
