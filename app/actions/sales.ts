"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin";
import type { AdminState } from "@/app/actions/admin";

/* Agenda comercial — ações do administrador (tabelas com acesso só de admin). */

const uuid = z.string().uuid();
const fail = (message: string): AdminState & { link?: string; waText?: string } => ({ error: message });
const opt = (fd: FormData, k: string, max: number) => {
  const v = String(fd.get(k) ?? "").trim().slice(0, max);
  return v || null;
};
const https = (v: string | null) => (v && /^https:\/\/\S+$/.test(v) ? v : null);
const refresh = () => {
  revalidatePath("/admin/comercial", "layout");
};

/* ---------- Vendedores ---------- */
export async function saveRep(_: AdminState, fd: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const id = String(fd.get("id") ?? "");
  const name = String(fd.get("name") ?? "").trim();
  if (name.length < 2) return fail("Informe o nome do vendedor.");
  const row = { name: name.slice(0, 120), phone: opt(fd, "phone", 30), notes: opt(fd, "notes", 500), active: fd.get("active") !== "off", updated_at: new Date().toISOString() };
  const { error } = uuid.safeParse(id).success
    ? await supabase.from("sales_reps").update(row).eq("id", id)
    : await supabase.from("sales_reps").insert(row);
  if (error) return fail(error.code === "42P01" ? "Falta rodar a migração 24 no Supabase." : "Não foi possível salvar o vendedor.");
  refresh();
  return { ok: true, message: "Vendedor salvo." };
}

/** Gera um link novo (o anterior para de funcionar na hora). */
export async function issueRepLink(_: AdminState, fd: FormData): Promise<AdminState & { link?: string; waText?: string }> {
  const { supabase } = await requireAdmin();
  const id = String(fd.get("id") ?? "");
  const days = [30, 90, 180, 365].includes(Number(fd.get("days"))) ? Number(fd.get("days")) : 90;
  if (!uuid.safeParse(id).success) return fail("Vendedor inválido.");
  const { newRepToken } = await import("@/lib/sales");
  const { raw, hash } = newRepToken();
  const expires = new Date(Date.now() + days * 864e5).toISOString();
  const { data, error } = await supabase.from("sales_reps").update({ token_hash: hash, token_expires_at: expires, active: true, updated_at: new Date().toISOString() }).eq("id", id).select("name").single();
  if (error || !data) return fail("Não foi possível gerar o link.");
  const { publicOrigin } = await import("@/lib/origin");
  const link = `${await publicOrigin()}/v/${raw}`;
  const first = String(data.name).split(/\s+/)[0];
  const waText = `Hola ${first}, este es tu enlace de la agenda de visitas de Araújo Tech:\n${link}\n\nGuardalo en tu celular (Compartir › Agregar a inicio). Es personal: no lo compartas.`;
  refresh();
  return { ok: true, message: `Link gerado. Vale por ${days} dias.`, link, waText };
}

export async function revokeRepLink(_: AdminState, fd: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const id = String(fd.get("id") ?? "");
  if (!uuid.safeParse(id).success) return fail("Vendedor inválido.");
  const { error } = await supabase.from("sales_reps").update({ token_hash: null, token_expires_at: null, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) return fail("Não foi possível cancelar o link.");
  refresh();
  return { ok: true, message: "Link cancelado. O vendedor não acessa mais a agenda." };
}

/* ---------- Sistemas para apresentar ---------- */
export async function saveProduct(_: AdminState, fd: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const id = String(fd.get("id") ?? "");
  const name = String(fd.get("name") ?? "").trim();
  if (name.length < 2) return fail("Informe o nome do sistema.");
  const linkRaw = opt(fd, "link", 500);
  if (linkRaw && !https(linkRaw)) return fail("O link precisa começar com https://");
  const row = { name: name.slice(0, 80), description: opt(fd, "description", 300), link: https(linkRaw), active: fd.get("active") !== "off", sort: Number(fd.get("sort")) || 0 };
  const { error } = uuid.safeParse(id).success
    ? await supabase.from("sales_products").update(row).eq("id", id)
    : await supabase.from("sales_products").insert(row);
  if (error) return fail(error.code === "42P01" ? "Falta rodar a migração 24 no Supabase." : "Não foi possível salvar o sistema.");
  refresh();
  return { ok: true, message: "Sistema salvo." };
}

/* ---------- Visitas ---------- */
export async function saveVisit(_: AdminState, fd: FormData): Promise<AdminState & { visitId?: string }> {
  const { supabase } = await requireAdmin();
  const { asuncionInstant } = await import("@/lib/sales");
  const id = String(fd.get("id") ?? "");
  const rep = String(fd.get("rep_id") ?? "");
  const business = String(fd.get("business_name") ?? "").trim();
  const when = asuncionInstant(String(fd.get("date") ?? ""), String(fd.get("time") ?? ""));
  if (!uuid.safeParse(rep).success) return fail("Escolha o vendedor.");
  if (business.length < 2) return fail("Informe o nome do estabelecimento.");
  if (!when) return fail("Informe a data e a hora.");
  const mapsRaw = opt(fd, "maps_url", 500);
  if (mapsRaw && !https(mapsRaw)) return fail("O link do mapa precisa começar com https://");
  const kind = ["visit", "call", "whatsapp"].includes(String(fd.get("kind"))) ? String(fd.get("kind")) : "visit";
  const products = fd.getAll("product_ids").map(String).filter((x) => uuid.safeParse(x).success);
  const row = {
    rep_id: rep, kind, business_name: business.slice(0, 160), contact_name: opt(fd, "contact_name", 120), contact_phone: opt(fd, "contact_phone", 30),
    address: opt(fd, "address", 240), city: opt(fd, "city", 80), maps_url: https(mapsRaw), scheduled_at: when, product_ids: products,
    instructions: opt(fd, "instructions", 1000), updated_at: new Date().toISOString(),
  };
  if (uuid.safeParse(id).success) {
    const { data: before } = await supabase.from("sales_visits").select("scheduled_at, rep_id").eq("id", id).single();
    const { error } = await supabase.from("sales_visits").update(row).eq("id", id);
    if (error) return fail("Não foi possível salvar a visita.");
    const { fmtDateTime } = await import("@/lib/sales-labels");
    const moved = before && new Date(before.scheduled_at).getTime() !== new Date(when).getTime();
    await supabase.from("sales_visit_log").insert({
      visit_id: id, actor: "admin", action: moved ? "rescheduled" : "edited",
      detail: moved ? `De ${fmtDateTime(before!.scheduled_at, "pt")} para ${fmtDateTime(when, "pt")}` : null,
    });
    refresh();
    return { ok: true, message: "Visita salva.", visitId: id };
  }
  const { data, error } = await supabase.from("sales_visits").insert(row).select("id").single();
  if (error || !data) return fail(error?.code === "42P01" ? "Falta rodar a migração 24 no Supabase." : "Não foi possível criar a visita.");
  await supabase.from("sales_visit_log").insert({ visit_id: data.id, actor: "admin", action: "created", detail: null });
  refresh();
  return { ok: true, message: "Visita criada.", visitId: data.id };
}

export async function cancelVisit(_: AdminState, fd: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const id = String(fd.get("id") ?? "");
  if (!uuid.safeParse(id).success) return fail("Visita inválida.");
  const { error } = await supabase.from("sales_visits").update({ status: "canceled", updated_at: new Date().toISOString() }).eq("id", id).eq("status", "scheduled");
  if (error) return fail("Não foi possível cancelar.");
  await supabase.from("sales_visit_log").insert({ visit_id: id, actor: "admin", action: "canceled", detail: opt(fd, "reason", 300) });
  refresh();
  return { ok: true, message: "Visita cancelada." };
}

/* Atalhos para botões de confirmação (sem formulário). */
export async function revokeRepLinkById(id: string): Promise<AdminState> {
  const fd = new FormData();
  fd.set("id", id);
  return revokeRepLink({}, fd);
}
export async function cancelVisitById(id: string): Promise<AdminState> {
  const fd = new FormData();
  fd.set("id", id);
  return cancelVisit({}, fd);
}
