import "server-only";
import { adminClient } from "@/lib/supabase/admin";
import type { SalesClient, SalesDeal, SalesDealLog, SalesLog, SalesProduct, SalesVisit } from "@/lib/sales";

/** Tudo de um vendedor (só dele), para a página do link. */
export async function repData(repId: string) {
  const admin = adminClient();
  if (!admin) return null;
  const [{ data: visits }, { data: products }, { data: deals }] = await Promise.all([
    admin.from("sales_visits").select("*").eq("rep_id", repId).order("scheduled_at", { ascending: true }).limit(1000),
    admin.from("sales_products").select("*").order("sort").order("name"),
    admin.from("sales_deals").select("*").eq("rep_id", repId).order("updated_at", { ascending: false }).limit(500),
  ]);
  // Visitas excluídas pelo escritório não aparecem para o vendedor (migração 29)
  return { visits: ((visits ?? []) as SalesVisit[]).filter((v) => !v.deleted_at), products: (products ?? []) as SalesProduct[], deals: (deals ?? []) as SalesDeal[] };
}

/** Linha do tempo de um cliente: todas as atividades da mesma cadeia (primeira visita e retornos). */
export function chainOf(v: SalesVisit, all: SalesVisit[]) {
  const key = (x: SalesVisit) => x.deal_id ?? x.root_id ?? x.id;
  const root = key(v);
  return all.filter((x) => key(x) === root).sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));
}

/** Último contato feito e próximo contato agendado da cadeia. */
export function chainDates(chain: SalesVisit[]) {
  // Último contato = quando o vendedor informou que a atividade foi feita (não a data marcada).
  const reported = chain.filter((x) => x.reported_at && x.status === "done").sort((a, b) => b.reported_at!.localeCompare(a.reported_at!));
  const next = chain.filter((x) => x.status === "scheduled").sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));
  return { last: reported[0]?.reported_at ?? null, next: next[0]?.scheduled_at ?? null };
}

export async function logsOf(ids: string[]): Promise<SalesLog[]> {
  const admin = adminClient();
  if (!admin || !ids.length) return [];
  const { data } = await admin.from("sales_visit_log").select("*").in("visit_id", ids).order("created_at", { ascending: true });
  return (data ?? []) as SalesLog[];
}

export async function dealLogsOf(ids: string[]): Promise<SalesDealLog[]> {
  const admin = adminClient();
  if (!admin || !ids.length) return [];
  const { data } = await admin.from("sales_deal_log").select("*").in("deal_id", ids).order("created_at", { ascending: true });
  return (data ?? []) as SalesDealLog[];
}

/**
 * Vendas e comissões do vendedor (link do vendedor): os clientes que ele fechou e a comissão
 * dos últimos meses, com a mesma conta do Resumo do dono (regra dele ou a geral).
 */
export async function repSales(repId: string, today: string) {
  const admin = adminClient();
  if (!admin) return null;
  const { data: cs } = await admin.from("sales_clients").select("*").eq("rep_id", repId).eq("demo", false).limit(2000);
  const clients = (cs ?? []) as SalesClient[];
  const ids = clients.map((c) => c.id);
  const [{ data: pays }, { data: cfgRow }, { data: rule }, { data: payouts }, { data: prods }] = await Promise.all([
    ids.length ? admin.from("sales_client_payments").select("client_id, period, amount, paid_at").in("client_id", ids).limit(20000) : Promise.resolve({ data: [] }),
    admin.from("sales_config").select("*").eq("id", 1).maybeSingle(),
    admin.from("sales_commission_rules").select("*").eq("rep_id", repId).maybeSingle(),
    admin.from("sales_commission_payouts").select("*").eq("rep_id", repId).limit(60),
    admin.from("sales_products").select("id, name"),
  ]);
  const { commissions } = await import("@/lib/sales-summary");
  const c0 = cfgRow as { commission_mode?: "recurring" | "first" | "fixed"; commission_pct?: number; commission_fixed?: number } | null;
  const cfg = { mode: c0?.commission_mode ?? "recurring", pct: Number(c0?.commission_pct ?? 10), fixed: Number(c0?.commission_fixed ?? 0) } as const;
  const rules = rule ? [rule as { rep_id: string; pct: number | null; fixed: number | null }] : [];
  const months = [0, 1, 2].map((k) => { const d = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1 - k, 1)); return d.toISOString().slice(0, 7); });
  const paidOut = new Map(((payouts ?? []) as { period: string; amount: number; paid_at?: string | null }[]).map((p) => [String(p.period).slice(0, 7), p]));
  const byMonth = months.map((m) => {
    const r = commissions(clients, (pays ?? []) as { client_id: string; period: string; amount: number; paid_at: string }[], m, cfg, rules)[0];
    return { month: m, base: r?.base ?? 0, amount: r?.amount ?? 0, payments: r?.payments ?? 0, pct: r?.pct ?? rules[0]?.pct ?? cfg.pct, paid: paidOut.has(m) };
  });
  const prodName = new Map(((prods ?? []) as { id: string; name: string }[]).map((p) => [p.id, p.name]));
  // Comissão de cada mensalidade paga; paga ao vendedor quando o mês dela foi marcado como pago no Resumo
  const { commissionByPayment } = await import("@/lib/sales-summary");
  const per = commissionByPayment(clients, (pays ?? []) as { client_id: string; period: string; amount: number; paid_at: string }[], cfg, rules);
  const genOf = new Map<string, { gen: number; paid: number }>();
  let gen = 0, paid = 0;
  for (const [key, v] of per) {
    const id = key.split("|")[0];
    const o = genOf.get(id) ?? genOf.set(id, { gen: 0, paid: 0 }).get(id)!;
    o.gen += v.value; gen += v.value;
    if (paidOut.has(v.month)) { o.paid += v.value; paid += v.value; }
  }
  return {
    clients: clients.map((c) => ({ ...c, system: prodName.get(c.product_id ?? "") ?? "", comGen: genOf.get(c.id)?.gen ?? 0, comPaid: genOf.get(c.id)?.paid ?? 0 })),
    byMonth, mode: cfg.mode, totals: { gen, paid, pending: gen - paid },
  };
}
