import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { monthRange } from "@/lib/workshop";
import { fetchAll } from "@/lib/supabase/fetch-all";

export interface MonthReport {
  opened: number;
  delivered: number;
  revenue: number;
  avgTicket: number;
  labor: number;
  parts: number;
  byStatus: Record<string, number>;
  topServices: { description: string; count: number }[];
  appointments: number;
  noShows: number;
  deliveredOrders: { id: string; number: number; closed_at: string; total: number; client: string; vehicle: string; plate: string | null }[];
}

/** Indicadores reais do mês (no fuso da oficina) calculados a partir das ordens e da agenda. */
export async function monthReport(supabase: SupabaseClient, workshopId: string, month: string, tz: string): Promise<MonthReport> {
  const { from, to } = monthRange(month, tz);
  // Lê página por página: a API devolve no máximo 1000 linhas por consulta, e um mês movimentado
  // pode ter mais ordens do que isso. Com leitura incompleta o relatório não é exibido (melhor um
  // erro visível do que um faturamento errado).
  const [openedAll, deliveredAll, apptsAll] = await Promise.all([
    fetchAll((a, b) =>
      supabase.from("service_orders").select("status", { count: "exact" }).eq("workshop_id", workshopId).gte("opened_at", from).lt("opened_at", to).order("id").range(a, b),
    ),
    fetchAll((a, b) =>
      supabase
        .from("service_orders")
        .select("id, number, closed_at, total, clients(name), shop_vehicles(make, model, year, plate), service_order_items(kind, description, quantity, unit_price)", { count: "exact" })
        .eq("workshop_id", workshopId)
        .eq("status", "delivered")
        .gte("closed_at", from)
        .lt("closed_at", to)
        .order("closed_at")
        .order("id")
        .range(a, b),
    ),
    fetchAll((a, b) =>
      supabase.from("appointments").select("status", { count: "exact" }).eq("workshop_id", workshopId).gte("starts_at", from).lt("starts_at", to).order("id").range(a, b),
    ),
  ]);
  if (!openedAll.complete || !deliveredAll.complete || !apptsAll.complete) throw new Error("report_incomplete");
  const opened = openedAll.rows;
  const delivered = deliveredAll.rows;
  const appts = apptsAll.rows;

  const byStatus: Record<string, number> = {};
  for (const o of opened ?? []) byStatus[o.status] = (byStatus[o.status] ?? 0) + 1;

  let labor = 0;
  let parts = 0;
  const services = new Map<string, { description: string; count: number }>();
  const deliveredOrders: MonthReport["deliveredOrders"] = [];
  for (const o of delivered ?? []) {
    const items = (o.service_order_items ?? []) as { kind: string; description: string; quantity: number; unit_price: number }[];
    for (const i of items) {
      const v = Number(i.quantity) * Number(i.unit_price);
      if (i.kind === "labor") {
        labor += v;
        const key = i.description.trim().toLocaleLowerCase();
        const cur = services.get(key) ?? { description: i.description.trim(), count: 0 };
        cur.count += 1;
        services.set(key, cur);
      } else parts += v;
    }
    const veh = o.shop_vehicles as unknown as { make: string; model: string; year: number | null; plate: string | null } | null;
    deliveredOrders.push({
      id: o.id,
      number: o.number,
      closed_at: o.closed_at as string,
      total: Number(o.total),
      client: (o.clients as unknown as { name: string } | null)?.name ?? "",
      vehicle: veh ? `${veh.make} ${veh.model}${veh.year ? ` ${veh.year}` : ""}` : "",
      plate: veh?.plate ?? null,
    });
  }
  const revenue = deliveredOrders.reduce((s, o) => s + o.total, 0);
  return {
    opened: (opened ?? []).length,
    delivered: deliveredOrders.length,
    revenue,
    avgTicket: deliveredOrders.length ? revenue / deliveredOrders.length : 0,
    labor,
    parts,
    byStatus,
    topServices: [...services.values()].sort((a, b) => b.count - a.count).slice(0, 8),
    appointments: (appts ?? []).length,
    noShows: (appts ?? []).filter((a) => a.status === "no_show").length,
    deliveredOrders,
  };
}

export const validMonth = (m?: string | null) => (m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? m : null);
