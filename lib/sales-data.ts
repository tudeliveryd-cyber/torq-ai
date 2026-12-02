import "server-only";
import { adminClient } from "@/lib/supabase/admin";
import type { SalesDeal, SalesDealLog, SalesLog, SalesProduct, SalesVisit } from "@/lib/sales";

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
