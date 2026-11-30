import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { STAGE } from "@/lib/sales-labels";

/*
 * Dados fictícios para testar o Comercial na homologação. Tudo é marcado com demo = true
 * e pode ser apagado de uma vez. Sem telefones (não inventamos números reais).
 */

const DAY = 864e5;
const at = (days: number, hour = 9) => {
  const d = new Date(Date.now() + days * DAY);
  const ymd = new Date(d.getTime() - 3 * 3600e3).toISOString().slice(0, 10);
  return `${ymd}T${String(hour).padStart(2, "0")}:00:00-03:00`;
};
const firstOfMonth = (plus: number, day = 6) => {
  const n = new Date(Date.now() - 3 * 3600e3);
  const d = new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth() + plus, day));
  return `${d.toISOString().slice(0, 10)}T10:00:00-03:00`;
};

type Seed = {
  name: string; city: string; rep: number; stage: "new" | "visited" | "negotiating" | "analysis" | "follow_up" | "won" | "lost";
  product: number; createdDaysAgo: number; visitDaysAgo?: number; next?: string; nextReason?: string;
  demo?: boolean; proposal?: boolean; interest?: "high" | "medium" | "low" | "none"; notes?: string;
  plan?: string; amount?: number; dueDay?: number; lostReason?: string; paidMonths?: number;
};

const SEEDS: Seed[] = [
  { name: "Taller El Progreso (ejemplo)", city: "Santa Rita", rep: 0, stage: "new", product: 0, createdDaysAgo: 1, next: at(1, 10), nextReason: "Primera visita: presentar TORQ AI" },
  { name: "Lubricentro San José (ejemplo)", city: "Santa Rosa del Monday", rep: 1, stage: "new", product: 0, createdDaysAgo: 2, next: at(2, 15), nextReason: "Primera visita" },
  { name: "Ferretería La Unión (ejemplo)", city: "Santa Rita", rep: 2, stage: "new", product: 1, createdDaysAgo: 0, next: at(0, 17), nextReason: "Ofrecer anuncio en la Guía" },
  { name: "Taller Mecánico Don Ramón (ejemplo)", city: "Santa Rita", rep: 0, stage: "visited", product: 0, createdDaysAgo: 6, visitDaysAgo: 3, interest: "medium", demo: true, notes: "Conoció el sistema, le gustó el presupuesto por link." },
  { name: "Supermercado Primavera (ejemplo)", city: "Santa Rita", rep: 1, stage: "negotiating", product: 2, createdDaysAgo: 12, visitDaysAgo: 4, interest: "high", demo: true, proposal: true, notes: "Pidió precio del plan anual con 2 sucursales.", next: at(3, 11), nextReason: "Llevar propuesta con descuento anual" },
  { name: "Auto Repuestos Itapúa (ejemplo)", city: "Naranjal", rep: 0, stage: "negotiating", product: 0, createdDaysAgo: 9, visitDaysAgo: 2, interest: "high", proposal: true, notes: "Quiere 3 usuarios.", next: at(5, 16), nextReason: "Cerrar plan Multi" },
  { name: "Taller Hermanos Benítez (ejemplo)", city: "Santa Rita", rep: 2, stage: "analysis", product: 0, createdDaysAgo: 15, visitDaysAgo: 5, interest: "medium", demo: true, proposal: true, notes: "Lo va a consultar con el socio.", next: at(7, 9), nextReason: "Respuesta después de hablar con el socio" },
  { name: "Restaurante Sabor Mineiro (ejemplo)", city: "Santa Rita", rep: 1, stage: "analysis", product: 1, createdDaysAgo: 20, visitDaysAgo: 8, interest: "medium", notes: "Pidió volver en enero, después de las fiestas.", next: firstOfMonth(1, 8), nextReason: "Volver en enero como pidió" },
  { name: "Agro Repuestos del Este (ejemplo)", city: "Santa Rosa del Monday", rep: 0, stage: "follow_up", product: 0, createdDaysAgo: 25, visitDaysAgo: 10, interest: "low", notes: "Ahora no tiene tiempo. Volver en febrero.", next: firstOfMonth(2, 10), nextReason: "Volver en febrero" },
  { name: "Gomería 24 Horas (ejemplo)", city: "Santa Rita", rep: 2, stage: "follow_up", product: 1, createdDaysAgo: 4, visitDaysAgo: 1, interest: "medium", notes: "Pidió que lo llamen el lunes.", next: at(4, 8), nextReason: "Llamar para confirmar el anuncio" },
  { name: "Taller Central Motos (ejemplo)", city: "Santa Rita", rep: 0, stage: "won", product: 0, createdDaysAgo: 28, visitDaysAgo: 7, interest: "high", demo: true, proposal: true, plan: "TORQ CAR", amount: 150000, dueDay: 5, paidMonths: 1, notes: "Firmó y pagó el primer mes." },
  { name: "Panadería La Espiga (ejemplo)", city: "Santa Rita", rep: 1, stage: "won", product: 1, createdDaysAgo: 18, visitDaysAgo: 6, interest: "high", proposal: true, plan: "Anuncio destacado", amount: 100000, dueDay: 10, paidMonths: 0, notes: "Confirmó por WhatsApp y envió el comprobante." },
  { name: "Diesel Service Paraguay (ejemplo)", city: "Naranjal", rep: 2, stage: "won", product: 0, createdDaysAgo: 40, visitDaysAgo: 30, interest: "high", demo: true, proposal: true, plan: "TORQ MULTI", amount: 250000, dueDay: 28, paidMonths: 1 },
  { name: "Taller Nuevo Horizonte (ejemplo)", city: "Santa Rita", rep: 0, stage: "lost", product: 0, createdDaysAgo: 14, visitDaysAgo: 9, interest: "low", demo: true, lostReason: "Ya usa otro sistema y no quiere cambiar." },
  { name: "Almacén Don Pedro (ejemplo)", city: "Santa Rosa del Monday", rep: 1, stage: "lost", product: 1, createdDaysAgo: 22, visitDaysAgo: 11, interest: "none", lostReason: "Le pareció caro para su negocio." },
];

export async function seedSalesDemo(db: SupabaseClient, who: string): Promise<string | null> {
  const { count } = await db.from("sales_deals").select("id", { count: "exact", head: true }).eq("demo", true);
  if ((count ?? 0) > 0) return "Os dados de exemplo já estão carregados. Apague antes de carregar de novo.";

  const { data: prods, error: e1 } = await db
    .from("sales_products")
    .insert([
      { name: "TORQ AI (ejemplo)", description: "Presupuestos por link e IA para talleres", link: "https://torqaiassist.com", sort: 900, demo: true },
      { name: "Guía de Santa Rita (ejemplo)", description: "Anuncio del comercio en la guía", link: "https://guiadesantarita.com", sort: 901, demo: true },
      { name: "VITRIX (ejemplo)", description: "Catálogo digital inteligente", sort: 902, demo: true },
    ])
    .select("id, sort");
  if (e1 || !prods) return e1?.code === "42P01" ? "Falta rodar a migração 24." : "Não foi possível criar os sistemas de exemplo.";
  const P = prods.sort((a, b) => a.sort - b.sort).map((p) => p.id as string);

  const { data: reps, error: e2 } = await db
    .from("sales_reps")
    .insert([{ name: "Lucas Ferreira (ejemplo)", demo: true }, { name: "María González (ejemplo)", demo: true }, { name: "Diego Ortiz (ejemplo)", demo: true }])
    .select("id, name");
  if (e2 || !reps) return "Não foi possível criar os vendedores de exemplo.";
  const R = ["Lucas Ferreira (ejemplo)", "María González (ejemplo)", "Diego Ortiz (ejemplo)"].map((n) => reps.find((r) => r.name === n)!.id as string);

  for (const s of SEEDS) {
    const created = new Date(Date.now() - s.createdDaysAgo * DAY).toISOString();
    const visitAt = s.visitDaysAgo !== undefined ? at(-s.visitDaysAgo, 10) : null;
    const wonAt = s.stage === "won" ? new Date(Date.now() - Math.max(0, (s.visitDaysAgo ?? 1) - 1) * DAY).toISOString() : null;
    const lostAt = s.stage === "lost" ? new Date(Date.now() - Math.max(0, (s.visitDaysAgo ?? 1) - 1) * DAY).toISOString() : null;
    const { data: deal, error } = await db
      .from("sales_deals")
      .insert({
        rep_id: R[s.rep], business_name: s.name, city: s.city, stage: s.stage, product_ids: [P[s.product]], created_at: created, stage_changed_at: wonAt ?? lostAt ?? created,
        demo_at: s.demo && visitAt ? visitAt : null, proposal_at: s.proposal && visitAt ? visitAt : null,
        won_at: wonAt, won_rep_id: wonAt ? R[s.rep] : null, won_product_id: wonAt ? P[s.product] : null, won_plan: s.plan ?? null, won_amount: s.amount ?? null,
        lost_at: lostAt, lost_reason: s.lostReason ?? null, demo: true,
      })
      .select("id")
      .single();
    if (error || !deal) return "Não foi possível criar os negócios de exemplo.";
    const logs: Record<string, unknown>[] = [{ deal_id: deal.id, actor: "admin", actor_name: who, to_stage: "new", detail: "Negocio creado · Nuevo contacto", created_at: created }];
    let firstVisit: string | null = null;
    if (visitAt) {
      const { data: v } = await db
        .from("sales_visits")
        .insert({
          rep_id: R[s.rep], deal_id: deal.id, business_name: s.name, city: s.city, product_ids: [P[s.product]], scheduled_at: visitAt,
          status: "done", interest: s.interest ?? null, result_notes: s.notes ?? "Visita realizada.", reported_at: visitAt, did_demo: !!s.demo, sent_proposal: !!s.proposal,
          instructions: "Presentar el sistema",
        })
        .select("id")
        .single();
      firstVisit = v?.id ?? null;
      if (s.stage !== "new") logs.push({ deal_id: deal.id, visit_id: firstVisit, actor: "rep", actor_name: reps[s.rep]?.name ?? null, from_stage: "new", to_stage: s.stage, detail: `Nuevo contacto → ${STAGE.es[s.stage]}`, created_at: visitAt });
    }
    if (s.next) {
      await db.from("sales_visits").insert({
        rep_id: R[s.rep], deal_id: deal.id, parent_id: firstVisit, root_id: firstVisit, business_name: s.name, city: s.city, product_ids: [P[s.product]],
        scheduled_at: s.next, instructions: s.nextReason ?? null, kind: s.stage === "follow_up" && s.rep === 2 ? "call" : "visit",
      });
    }
    await db.from("sales_deal_log").insert(logs);
    if (s.stage === "won") {
      const start = (wonAt ?? created).slice(0, 10);
      const { data: c } = await db
        .from("sales_clients")
        .insert({ business_name: s.name, city: s.city, product_id: P[s.product], plan: s.plan, amount: s.amount ?? 0, start_date: start, due_day: s.dueDay ?? 5, rep_id: R[s.rep], deal_id: deal.id, demo: true })
        .select("id, start_date, due_day")
        .single();
      if (c && s.paidMonths) {
        const { billingStatus } = await import("@/lib/sales");
        const st = billingStatus(c as { start_date: string; due_day: number }, new Set(), start);
        await db.from("sales_client_payments").insert({ client_id: c.id, period: st.period, amount: s.amount ?? 0 });
      }
    }
  }
  return null;
}

export async function clearSalesDemo(db: SupabaseClient): Promise<string | null> {
  const steps = [
    db.from("sales_clients").delete().eq("demo", true),
    db.from("sales_deals").delete().eq("demo", true),
  ];
  for (const s of steps) {
    const { error } = await s;
    if (error) return "Não foi possível apagar os dados de exemplo.";
  }
  // Visitas dos negócios de exemplo saem junto (cascata). Depois, vendedores e sistemas de exemplo.
  const { data: reps } = await db.from("sales_reps").select("id").eq("demo", true);
  const ids = (reps ?? []).map((r) => r.id as string);
  if (ids.length) await db.from("sales_visits").delete().in("rep_id", ids);
  await db.from("sales_reps").delete().eq("demo", true);
  await db.from("sales_products").delete().eq("demo", true);
  return null;
}
