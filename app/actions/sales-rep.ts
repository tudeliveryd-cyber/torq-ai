"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

/* Agenda comercial — ações do vendedor. Cada chamada confere o link (token) e que a visita é dele. */

export interface RepState { ok?: boolean; error?: string; message?: string; newVisitId?: string }
const uuid = z.string().uuid();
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
  return { token, rep, admin, visit: visit as import("@/lib/sales").SalesVisit };
}

/** Registrar como foi: realizada ou não, interesse, resumo e, se quiser, o próximo contato (nova atividade). */
export async function reportVisit(_: RepState, fd: FormData): Promise<RepState> {
  const c = await context(fd);
  if (!c) return { error: "El enlace no es válido o venció. Pida uno nuevo al administrador." };
  const { admin, visit, token } = c;
  if (visit.status === "canceled") return { error: "Esta visita fue cancelada." };
  const outcome = fd.get("outcome") === "not_done" ? "not_done" : "done";
  const interest = ["high", "medium", "low", "none"].includes(String(fd.get("interest"))) ? String(fd.get("interest")) : null;
  const notes = opt(fd, "result_notes", 2000);
  if (outcome === "done" && !notes) return { error: "Escriba un resumen de cómo fue la conversación." };
  const wantFollow = fd.get("follow") === "on";
  const { asuncionInstant } = await import("@/lib/sales");
  const followAt = wantFollow ? asuncionInstant(String(fd.get("follow_date") ?? ""), String(fd.get("follow_time") ?? "")) : null;
  const followReason = opt(fd, "follow_reason", 1000);
  if (wantFollow && !followAt) return { error: "Elija la fecha y el horario del próximo contacto." };
  if (wantFollow && followAt && new Date(followAt).getTime() < Date.now() - 60e3) return { error: "El próximo contacto tiene que ser en una fecha futura." };
  if (wantFollow && !followReason) return { error: "Escriba el motivo del próximo contacto." };

  // Uma visita já registrada pode ganhar um complemento: o resumo anterior fica no histórico
  const now = new Date().toISOString();
  const { error } = await admin
    .from("sales_visits")
    .update({ status: outcome, interest, result_notes: notes, reported_at: now, updated_at: now })
    .eq("id", visit.id);
  if (error) return { error: "No fue posible guardar. Intente de nuevo." };
  const { INTEREST } = await import("@/lib/sales-labels");
  await admin.from("sales_visit_log").insert({
    visit_id: visit.id, actor: "rep", action: "reported",
    detail: [outcome === "done" ? "Realizada" : "No se pudo realizar", interest ? INTEREST.es[interest as keyof typeof INTEREST.es] : null, notes].filter(Boolean).join(" · ").slice(0, 2000),
  });

  let newVisitId: string | undefined;
  if (wantFollow && followAt) {
    const kind = ["visit", "call", "whatsapp"].includes(String(fd.get("follow_kind"))) ? String(fd.get("follow_kind")) : "visit";
    const { data: created, error: e2 } = await admin
      .from("sales_visits")
      .insert({
        rep_id: visit.rep_id, parent_id: visit.id, root_id: visit.root_id ?? visit.id, kind,
        business_name: visit.business_name, contact_name: visit.contact_name, contact_phone: visit.contact_phone,
        address: visit.address, city: visit.city, maps_url: visit.maps_url, product_ids: visit.product_ids,
        scheduled_at: followAt, instructions: followReason,
      })
      .select("id")
      .single();
    if (e2 || !created) return { error: "El resultado se guardó, pero no se pudo agendar el próximo contacto. Intente de nuevo." };
    newVisitId = created.id;
    const { fmtDateTime } = await import("@/lib/sales-labels");
    await admin.from("sales_visit_log").insert([
      { visit_id: visit.id, actor: "rep", action: "follow_up", detail: `Próximo contacto: ${fmtDateTime(followAt, "es")} · ${followReason}` },
      { visit_id: created.id, actor: "rep", action: "created", detail: `Retorno de la visita del ${fmtDateTime(visit.scheduled_at, "es")}` },
    ]);
  }
  revalidatePath(`/v/${token}`, "layout");
  revalidatePath("/admin/comercial", "layout");
  return { ok: true, message: newVisitId ? "Guardado. El próximo contacto ya está en su agenda." : "Guardado.", newVisitId };
}

/** Reprogramar uma atividade ainda agendada (o cliente mudou a data). */
export async function rescheduleVisit(_: RepState, fd: FormData): Promise<RepState> {
  const c = await context(fd);
  if (!c) return { error: "El enlace no es válido o venció. Pida uno nuevo al administrador." };
  const { admin, visit, token } = c;
  if (visit.status !== "scheduled") return { error: "Solo se reprograman actividades agendadas. Para un nuevo encuentro use “Agendar nuevo contacto”." };
  const { asuncionInstant } = await import("@/lib/sales");
  const when = asuncionInstant(String(fd.get("date") ?? ""), String(fd.get("time") ?? ""));
  const reason = opt(fd, "reason", 300);
  if (!when) return { error: "Elija la nueva fecha y horario." };
  if (new Date(when).getTime() < Date.now() - 60e3) return { error: "La nueva fecha tiene que ser futura." };
  const { error } = await admin.from("sales_visits").update({ scheduled_at: when, updated_at: new Date().toISOString() }).eq("id", visit.id);
  if (error) return { error: "No fue posible reprogramar." };
  const { fmtDateTime } = await import("@/lib/sales-labels");
  await admin.from("sales_visit_log").insert({
    visit_id: visit.id, actor: "rep", action: "rescheduled",
    detail: [`De ${fmtDateTime(visit.scheduled_at, "es")} a ${fmtDateTime(when, "es")}`, reason].filter(Boolean).join(" · "),
  });
  revalidatePath(`/v/${token}`, "layout");
  revalidatePath("/admin/comercial", "layout");
  return { ok: true, message: "Reprogramada." };
}
