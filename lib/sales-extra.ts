import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { asuncionInstant, kindOf, type SalesDeal } from "@/lib/sales";
import { fmtDateTime, fmtGs } from "@/lib/sales-labels";

/*
 * Visita extra: atendimento feito sem agendamento prévio (o cliente chamou, apareceu, o vendedor passou e foi atendido).
 * Entra direto como "Realizada", marcada como extra, e conta no relatório junto com as agendadas que foram feitas.
 * Usado pelo escritório (Comercial) e pelo vendedor (link). Migração 29.
 */

type Lang = "pt" | "es";
export interface ExtraActor { kind: "admin" | "rep"; name: string; lang: Lang }

const T = {
  pt: {
    rep: "Escolha o vendedor.", business: "Informe o cliente (estabelecimento).", when: "Informe a data e a hora do atendimento.",
    future: "O atendimento extra é de algo que já aconteceu: a data não pode ser futura.", old: "A data é antiga demais (mais de 90 dias).",
    notes: "Escreva o que foi feito no atendimento.", deal: "Empresa não encontrada.", mig: "Falta rodar a migração 29 no Supabase.",
    fail: "Não foi possível registrar. Tente de novo.", log: "Visita extra (sem agendamento)",
  },
  es: {
    rep: "Vendedor inválido.", business: "Escriba el nombre del cliente (empresa).", when: "Elija la fecha y la hora de la atención.",
    future: "La visita extra es de algo que ya pasó: la fecha no puede ser futura.", old: "La fecha es demasiado antigua (más de 90 días).",
    notes: "Escriba qué se hizo en la atención.", deal: "Empresa no encontrada.", mig: "Falta una actualización del sistema. Avise al administrador.",
    fail: "No fue posible guardar. Intente de nuevo.", log: "Visita extra (sin agendar)",
  },
} as const;

const opt = (fd: FormData, k: string, max: number) => {
  const v = String(fd.get(k) ?? "").trim().slice(0, max);
  return v || null;
};
const isUuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

/** Valida o formulário e grava a visita extra. `repId` vem do link (vendedor) ou do formulário (escritório). */
export async function insertExtraVisit(db: SupabaseClient, fd: FormData, repId: string, actor: ExtraActor): Promise<{ id: string } | { error: string }> {
  const t = T[actor.lang];
  if (!isUuid(repId)) return { error: t.rep };
  const when = asuncionInstant(String(fd.get("date") ?? ""), String(fd.get("time") ?? ""));
  if (!when) return { error: t.when };
  const ms = new Date(when).getTime();
  if (ms > Date.now() + 15 * 60e3) return { error: t.future };
  if (ms < Date.now() - 90 * 864e5) return { error: t.old };
  const notes = opt(fd, "result_notes", 2000);
  if (!notes) return { error: t.notes };
  const amountRaw = String(fd.get("amount") ?? "").replace(/\D/g, "");
  const amount = amountRaw ? Math.min(99_999_999_999, Math.round(Number(amountRaw))) : null;
  const kind = kindOf(fd.get("kind"));

  // Empresa: uma que já está no funil (do mesmo vendedor, quando é o vendedor) ou uma nova.
  let deal: SalesDeal | null = null;
  const dealId = String(fd.get("deal_id") ?? "");
  if (isUuid(dealId)) {
    let q = db.from("sales_deals").select("*").eq("id", dealId);
    if (actor.kind === "rep") q = q.eq("rep_id", repId);
    deal = ((await q.maybeSingle()).data as SalesDeal | null) ?? null;
    if (!deal) return { error: t.deal };
  }
  const business = deal?.business_name ?? String(fd.get("business_name") ?? "").trim().slice(0, 160);
  if (business.length < 2) return { error: t.business };
  const info = deal
    ? { business_name: deal.business_name, contact_name: deal.contact_name, contact_phone: deal.contact_phone, address: deal.address, city: deal.city, maps_url: deal.maps_url }
    : { business_name: business, contact_name: opt(fd, "contact_name", 120), contact_phone: opt(fd, "contact_phone", 30), address: opt(fd, "address", 240), city: opt(fd, "city", 80), maps_url: null };
  const { data: prods } = await db.from("sales_products").select("id");
  const valid = new Set(((prods ?? []) as { id: string }[]).map((p) => p.id));
  const products = fd.getAll("product_ids").map(String).filter((x) => valid.has(x));
  const now = new Date().toISOString();

  // Confere a migração antes de criar qualquer coisa (para não deixar empresa sem visita)
  const probe = await db.from("sales_visits").select("unscheduled, amount").limit(1);
  if (probe.error) return { error: probe.error.code === "42703" || probe.error.code === "PGRST204" || /unscheduled|amount/.test(probe.error.message ?? "") ? t.mig : t.fail };

  let createdDeal = false;
  if (!deal) {
    const { data: nd, error: e0 } = await db
      .from("sales_deals")
      .insert({ ...info, rep_id: repId, product_ids: products, stage: "visited", stage_changed_at: now })
      .select("*")
      .single();
    if (e0 || !nd) return { error: t.fail };
    deal = nd as SalesDeal;
    createdDeal = true;
  }

  const { data: v, error } = await db
    .from("sales_visits")
    .insert({
      ...info, rep_id: repId, deal_id: deal.id, kind, scheduled_at: when, product_ids: products,
      instructions: opt(fd, "observations", 1000), status: "done", result_notes: notes, reported_at: now,
      unscheduled: true, amount,
    })
    .select("id")
    .single();
  if (error || !v) {
    if (createdDeal) await db.from("sales_deals").delete().eq("id", deal.id);
    return { error: error && (error.code === "42703" || error.code === "PGRST204") ? t.mig : t.fail };
  }
  const detail = [t.log, fmtDateTime(when, actor.lang), amount ? fmtGs(amount) : null].filter(Boolean).join(" · ");
  await db.from("sales_visit_log").insert({ visit_id: v.id, actor: actor.kind, actor_name: actor.name, action: "extra", detail: [detail, notes].join(" · ").slice(0, 2000) });
  if (createdDeal) {
    await db.from("sales_deal_log").insert({ deal_id: deal.id, visit_id: v.id, actor: actor.kind, actor_name: actor.name, to_stage: "visited", detail });
  } else {
    await db.from("sales_deal_log").insert({ deal_id: deal.id, visit_id: v.id, actor: actor.kind, actor_name: actor.name, detail });
    // Empresa que ainda não tinha sido visitada passa para "Visita realizada"
    if (deal.stage === "new") {
      const { error: e2 } = await db.from("sales_deals").update({ stage: "visited", stage_changed_at: now, updated_at: now }).eq("id", deal.id).eq("stage", "new");
      if (!e2) await db.from("sales_deal_log").insert({ deal_id: deal.id, visit_id: v.id, actor: actor.kind, actor_name: actor.name, from_stage: "new", to_stage: "visited", detail: t.log });
    }
  }
  return { id: v.id as string };
}
