"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

/* Agenda comercial — ações do vendedor. Cada chamada confere o link (token) e que a visita/negócio é dele. */

export interface RepState { ok?: boolean; error?: string; message?: string; newVisitId?: string }
const uuid = z.string().uuid();
const BAD_LINK = "El enlace no es válido o venció. Pida uno nuevo al administrador.";
const opt = (fd: FormData, k: string, max: number) => {
  const v = String(fd.get(k) ?? "").trim().slice(0, max);
  return v || null;
};

async function context(fd: FormData) {
  const { repFromToken } = await import("@/lib/sales");
  const { adminClient } = await import("@/lib/supabase/admin");
  const token = String(fd.get("t") ?? "");
  const rep = await repFromToken(token);
  const admin = adminClient();
  if (!rep || !admin) return null;
  const id = String(fd.get("visit") ?? "");
  if (!uuid.safeParse(id).success) return null;
  const { data: visit } = await admin.from("sales_visits").select("*").eq("id", id).eq("rep_id", rep.id).maybeSingle();
  if (!visit) return null;
  const v = visit as import("@/lib/sales").SalesVisit;
  // Excluída pelo escritório: sai da agenda do vendedor
  if (v.deleted_at) return null;
  const { data: deal } = v.deal_id ? await admin.from("sales_deals").select("*").eq("id", v.deal_id).maybeSingle() : { data: null };
  return { token, rep, admin, visit: v, deal: deal as import("@/lib/sales").SalesDeal | null };
}

const refresh = (token: string) => {
  revalidatePath(`/v/${token}`, "layout");
  revalidatePath("/comercial", "layout");
};

/** Registrar como foi: realizada ou não, interesse, demonstração/propuesta, resumen, etapa del negocio y próximo contacto. */
export async function reportVisit(_: RepState, fd: FormData): Promise<RepState> {
  const c = await context(fd);
  if (!c) return { error: BAD_LINK };
  const { admin, visit, token, deal, rep } = c;
  if (visit.status === "canceled") return { error: "Esta visita fue cancelada." };
  const outcome = fd.get("outcome") === "not_done" ? "not_done" : "done";
  const interest = ["high", "medium", "low", "none"].includes(String(fd.get("interest"))) ? String(fd.get("interest")) : null;
  const notes = opt(fd, "result_notes", 2000);
  const isInstall = visit.kind === "install";
  if (outcome === "done" && !notes) return { error: isInstall ? "Escriba qué se instaló y cómo quedó." : "Escriba un resumen de cómo fue la conversación." };
  const didDemo = !isInstall && outcome === "done" && fd.get("did_demo") === "on";
  const sentProposal = !isInstall && outcome === "done" && fd.get("sent_proposal") === "on";

  const { asuncionInstant } = await import("@/lib/sales");
  const wantFollow = fd.get("follow") === "on";
  const followAt = wantFollow ? asuncionInstant(String(fd.get("follow_date") ?? ""), String(fd.get("follow_time") ?? "")) : null;
  const followReason = opt(fd, "follow_reason", 1000);
  if (wantFollow && !followAt) return { error: "Elija la fecha y el horario del próximo contacto." };
  if (wantFollow && followAt && new Date(followAt).getTime() < Date.now() - 60e3) return { error: "El próximo contacto tiene que ser en una fecha futura." };
  if (wantFollow && !followReason) return { error: "Escriba el motivo del próximo contacto." };

  // Etapa del negocio (solo cuando la visita se hizo)
  const { parseStageInput, checkStage, applyStage, createFollowUp, parseInstall, markInstalled } = await import("@/lib/sales-deal");
  let stageInput = outcome === "done" && deal && !isInstall ? parseStageInput(fd) : null;
  const install = stageInput?.stage === "won" ? parseInstall(fd, fd.get("lg") === "pt" ? "pt" : "es") : null;
  if (install && "error" in install) return { error: install.error };
  if (stageInput) {
    // Con fecha de retorno y etapa "Visita realizada", el negocio pasa a "Retorno programado"
    if (wantFollow && stageInput.stage === "visited") stageInput = { ...stageInput, stage: "follow_up" };
    stageInput.hasFollowUp = wantFollow;
    const err = checkStage(stageInput, fd.get("lg") === "pt" ? "pt" : "es");
    if (err) return { error: err };
  }

  const now = new Date().toISOString();
  const { error } = await admin
    .from("sales_visits")
    .update({ status: outcome, interest, result_notes: notes, reported_at: now, updated_at: now, did_demo: didDemo, sent_proposal: sentProposal })
    .eq("id", visit.id);
  if (error) return { error: "No fue posible guardar. Intente de nuevo." };
  const { INTEREST } = await import("@/lib/sales-labels");
  await admin.from("sales_visit_log").insert({
    visit_id: visit.id, actor: "rep", actor_name: rep.name, action: "reported",
    detail: [
      outcome === "done" ? "Realizada" : "No se pudo realizar",
      interest ? INTEREST.es[interest as keyof typeof INTEREST.es] : null,
      didDemo ? "Hizo demostración" : null,
      sentProposal ? "Envió propuesta" : null,
      notes,
    ].filter(Boolean).join(" · ").slice(0, 2000),
  });

  const actor = { kind: "rep" as const, name: rep.name, repId: rep.id, lang: "es" as const };
  let newInstallId: string | undefined;
  if (deal) {
    const patch: Record<string, unknown> = {};
    if (didDemo && !deal.demo_at) patch.demo_at = now;
    if (sentProposal && !deal.proposal_at) patch.proposal_at = now;
    if (Object.keys(patch).length) await admin.from("sales_deals").update(patch).eq("id", deal.id);
    if (didDemo || sentProposal)
      await admin.from("sales_deal_log").insert({ deal_id: deal.id, visit_id: visit.id, actor: "rep", actor_name: rep.name, detail: [didDemo ? "Demostración realizada" : null, sentProposal ? "Propuesta enviada" : null].filter(Boolean).join(" · ") });
    if (isInstall && outcome === "done") {
      await markInstalled(admin, deal.id, visit.id, actor, notes);
    } else if (stageInput) {
      const err = await applyStage(admin, { ...deal, ...patch } as typeof deal, stageInput, actor, visit.id);
      if (err) return { error: err };
      // Venta cerrada con instalación agendada: queda en la agenda como Instalación
      if (install && !("error" in install)) {
        const id = await createFollowUp(admin, { ...deal, stage: "won" }, visit, { when: install.when, kind: "install", reason: install.notes ?? "Instalación", repId: visit.rep_id }, actor);
        if (!id) return { error: "La venta se guardó, pero no se pudo agendar la instalación. Agéndela de nuevo." };
        newInstallId = id;
      }
    } else if (outcome === "not_done" && wantFollow && (deal.stage === "new" || deal.stage === "visited")) {
      await applyStage(admin, deal, { stage: "follow_up", hasFollowUp: true }, actor, visit.id);
    }
  }

  let newVisitId: string | undefined;
  if (wantFollow && followAt) {
    const kind = (await import("@/lib/sales")).kindOf(fd.get("follow_kind"));
    if (deal) {
      newVisitId = (await createFollowUp(admin, deal, visit, { when: followAt, kind, reason: followReason, repId: visit.rep_id }, actor)) ?? undefined;
    }
    if (!newVisitId) return { error: "El resultado se guardó, pero no se pudo agendar el próximo contacto. Intente de nuevo." };
  }
  refresh(token);
  return {
    ok: true,
    message: newInstallId ? "Venta guardada. La instalación ya está en su agenda." : newVisitId ? "Guardado. El próximo contacto ya está en su agenda." : "Guardado.",
    newVisitId: newVisitId ?? newInstallId,
  };
}

/** Reprogramar una actividad todavía agendada (el cliente cambió la fecha). */
export async function rescheduleVisit(_: RepState, fd: FormData): Promise<RepState> {
  const c = await context(fd);
  if (!c) return { error: BAD_LINK };
  const { admin, visit, token, rep } = c;
  if (visit.status !== "scheduled") return { error: "Solo se reprograman actividades agendadas. Para un nuevo encuentro use “Agendar nuevo contacto”." };
  const { asuncionInstant } = await import("@/lib/sales");
  const when = asuncionInstant(String(fd.get("date") ?? ""), String(fd.get("time") ?? ""));
  const reason = opt(fd, "reason", 300);
  if (!when) return { error: "Elija la nueva fecha y horario." };
  if (new Date(when).getTime() < Date.now() - 60e3) return { error: "La nueva fecha tiene que ser futura." };
  const { error } = await admin.from("sales_visits").update({ scheduled_at: when, updated_at: new Date().toISOString() }).eq("id", visit.id);
  if (error) return { error: "No fue posible reprogramar." };
  const { fmtDateTime } = await import("@/lib/sales-labels");
  const detail = [`De ${fmtDateTime(visit.scheduled_at, "es")} a ${fmtDateTime(when, "es")}`, reason].filter(Boolean).join(" · ");
  await admin.from("sales_visit_log").insert({ visit_id: visit.id, actor: "rep", actor_name: rep.name, action: "rescheduled", detail });
  if (visit.deal_id) await admin.from("sales_deal_log").insert({ deal_id: visit.deal_id, visit_id: visit.id, actor: "rep", actor_name: rep.name, detail: `Reprogramada: ${detail}` });
  refresh(token);
  return { ok: true, message: "Reprogramada." };
}

/** O vendedor agenda uma visita por conta própria (empresa nova no funil, já com ele como responsável). */
export async function createRepVisit(_: RepState, fd: FormData): Promise<RepState> {
  const { repFromToken, asuncionInstant } = await import("@/lib/sales");
  const { adminClient } = await import("@/lib/supabase/admin");
  const token = String(fd.get("t") ?? "");
  const rep = await repFromToken(token);
  const admin = adminClient();
  if (!rep || !admin) return { error: BAD_LINK };
  const business = String(fd.get("business_name") ?? "").trim();
  if (business.length < 2) return { error: "Escriba el nombre de la empresa." };
  const when = asuncionInstant(String(fd.get("date") ?? ""), String(fd.get("time") ?? ""));
  if (!when) return { error: "Elija la fecha y el horario." };
  if (new Date(when).getTime() < Date.now() - 12 * 3600e3) return { error: "La fecha no puede ser de días anteriores." };
  const mapsRaw = opt(fd, "maps_url", 500);
  if (mapsRaw && !/^https:\/\/\S+$/.test(mapsRaw)) return { error: "El link del mapa tiene que empezar con https://" };
  const kind = (await import("@/lib/sales")).kindOf(fd.get("kind"));
  const { data: prods } = await admin.from("sales_products").select("id").eq("active", true);
  const valid = new Set((prods ?? []).map((p) => p.id as string));
  const products = fd.getAll("product_ids").map(String).filter((x) => valid.has(x));
  const info = {
    business_name: business.slice(0, 160), contact_name: opt(fd, "contact_name", 120), contact_phone: opt(fd, "contact_phone", 30),
    address: opt(fd, "address", 240), city: opt(fd, "city", 80), maps_url: mapsRaw,
  };
  const { data: deal, error: e1 } = await admin.from("sales_deals").insert({ ...info, rep_id: rep.id, product_ids: products }).select("id").single();
  if (e1 || !deal) return { error: "No fue posible guardar. Intente de nuevo." };
  const { data: visit, error: e2 } = await admin
    .from("sales_visits")
    .insert({ ...info, rep_id: rep.id, deal_id: deal.id, kind, scheduled_at: when, product_ids: products, instructions: opt(fd, "instructions", 1000) })
    .select("id")
    .single();
  if (e2 || !visit) return { error: "No fue posible guardar. Intente de nuevo." };
  const { fmtDateTime } = await import("@/lib/sales-labels");
  await admin.from("sales_deal_log").insert({ deal_id: deal.id, visit_id: visit.id, actor: "rep", actor_name: rep.name, to_stage: "new", detail: `Agendada por el vendedor · ${fmtDateTime(when, "es")}` });
  await admin.from("sales_visit_log").insert({ visit_id: visit.id, actor: "rep", actor_name: rep.name, action: "created", detail: "Agendada por el vendedor" });
  refresh(token);
  return { ok: true, message: "Visita agendada.", newVisitId: visit.id as string };
}

/** O vendedor registra uma visita extra: atendimento que fez sem estar agendado. */
export async function createRepExtra(_: RepState, fd: FormData): Promise<RepState> {
  const { repFromToken } = await import("@/lib/sales");
  const { adminClient } = await import("@/lib/supabase/admin");
  const token = String(fd.get("t") ?? "");
  const rep = await repFromToken(token);
  const admin = adminClient();
  if (!rep || !admin) return { error: BAD_LINK };
  const { insertExtraVisit } = await import("@/lib/sales-extra");
  const r = await insertExtraVisit(admin, fd, rep.id, { kind: "rep", name: rep.name, lang: fd.get("lg") === "pt" ? "pt" : "es" });
  if ("error" in r) return { error: r.error };
  refresh(token);
  return { ok: true, message: "Visita extra registrada.", newVisitId: r.id };
}
