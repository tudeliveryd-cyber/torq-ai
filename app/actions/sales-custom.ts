"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSales } from "@/lib/sales-auth";

/* Pedidos de sistema personalizado (migração 35): descrição do que o cliente quer + fotos, para a equipe orçar.
   O dono/sócio usa o login (RLS da equipe). O vendedor usa o link dele: o servidor confere o link e grava com a chave do servidor. */

export interface CustomState { ok?: boolean; error?: string; message?: string; id?: string }

const CUSTOM_BUCKET = "sales-custom";
const MAX_PHOTOS = 12;
const uuid = z.string().uuid();
const STATUSES = ["new", "analyzing", "quoted", "won", "lost"];
const opt = (fd: FormData, k: string, max: number) => {
  const v = String(fd.get(k) ?? "").trim().slice(0, max);
  return v || null;
};
const missing = (code?: string) => code === "42P01" || code === "PGRST205";
const refresh = (token?: string) => {
  revalidatePath("/comercial", "layout");
  revalidatePath("/minha-agenda");
  if (token) revalidatePath(`/v/${token}`, "layout");
};

function fields(fd: FormData, es: boolean) {
  const business = String(fd.get("business_name") ?? "").trim();
  const description = String(fd.get("description") ?? "").trim();
  if (business.length < 2) return { error: es ? "Escriba el nombre del cliente o negocio." : "Escreva o nome do cliente ou empresa." };
  if (description.length < 5) return { error: es ? "Describa cómo es el sistema que quiere el cliente." : "Descreva como é o sistema que o cliente quer." };
  return {
    row: {
      business_name: business.slice(0, 160), description: description.slice(0, 5000),
      contact_name: opt(fd, "contact_name", 120), contact_phone: opt(fd, "contact_phone", 30),
    },
  };
}

/** Confere se a foto é mesmo uma imagem (pelos primeiros bytes). */
async function photoBytes(file: FormDataEntryValue | null) {
  if (!(file instanceof File) || file.size === 0 || file.size > 2 * 1024 * 1024) return null;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const { sniffImage } = await import("@/lib/media/server");
  const mime = sniffImage(bytes);
  return mime ? { bytes, mime, ext: mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg" } : null;
}

/* ---------- Dono / sócio (login do Painel) ---------- */

export async function saveCustomRequest(_: CustomState, fd: FormData): Promise<CustomState> {
  const { supabase, name } = await requireSales("/comercial/personalizados");
  const f = fields(fd, false);
  if ("error" in f) return { error: f.error };
  const id = String(fd.get("id") ?? "");
  const link = (k: string) => (uuid.safeParse(String(fd.get(k) ?? "")).success ? String(fd.get(k)) : null);
  const q = uuid.safeParse(id).success
    ? supabase.from("sales_custom_requests").update({ ...f.row, updated_at: new Date().toISOString() }).eq("id", id).select("id").single()
    : supabase.from("sales_custom_requests").insert({ ...f.row, task_id: link("task_id"), visit_id: link("visit_id"), deal_id: link("deal_id"), author_name: name }).select("id").single();
  const { data, error } = await q;
  if (error || !data) return { error: missing(error?.code) ? "Falta rodar a migração 35 no Supabase." : "Não foi possível salvar o pedido." };
  refresh();
  return { ok: true, id: data.id, message: "Pedido salvo." };
}

export async function addCustomPhoto(fd: FormData): Promise<CustomState> {
  const { supabase } = await requireSales("/comercial/personalizados");
  const id = String(fd.get("request_id") ?? "");
  if (!uuid.safeParse(id).success) return { error: "Pedido inválido." };
  const p = await photoBytes(fd.get("photo"));
  if (!p) return { error: "A foto não pôde ser lida. Tente outra." };
  const { count } = await supabase.from("sales_custom_request_photos").select("id", { count: "exact", head: true }).eq("request_id", id);
  if ((count ?? 0) >= MAX_PHOTOS) return { error: `Limite de ${MAX_PHOTOS} fotos por pedido.` };
  const path = `${id}/${randomUUID()}.${p.ext}`;
  const { error: up } = await supabase.storage.from(CUSTOM_BUCKET).upload(path, p.bytes, { contentType: p.mime, upsert: false });
  if (up) return { error: "Não foi possível enviar a foto." };
  const { error } = await supabase.from("sales_custom_request_photos").insert({ request_id: id, storage_path: path });
  if (error) {
    await supabase.storage.from(CUSTOM_BUCKET).remove([path]);
    return { error: "Não foi possível salvar a foto." };
  }
  refresh();
  return { ok: true };
}

export async function removeCustomPhoto(fd: FormData) {
  const { supabase } = await requireSales("/comercial/personalizados");
  const id = Number(fd.get("photo_id"));
  if (!Number.isInteger(id)) return;
  const { data } = await supabase.from("sales_custom_request_photos").select("storage_path").eq("id", id).maybeSingle();
  if (!data) return;
  const { error } = await supabase.from("sales_custom_request_photos").delete().eq("id", id);
  if (!error) await supabase.storage.from(CUSTOM_BUCKET).remove([data.storage_path]);
  refresh();
}

/** Situação e orçamento. */
export async function updateCustomQuote(_: CustomState, fd: FormData): Promise<CustomState> {
  const { supabase } = await requireSales("/comercial/personalizados");
  const id = String(fd.get("id") ?? "");
  if (!uuid.safeParse(id).success) return { error: "Pedido inválido." };
  const status = STATUSES.includes(String(fd.get("status"))) ? String(fd.get("status")) : "new";
  const raw = String(fd.get("quote_amount") ?? "").replace(/\D/g, "");
  const days = Number(String(fd.get("quote_days") ?? "").replace(/\D/g, ""));
  const { error } = await supabase.from("sales_custom_requests").update({
    status, quote_amount: raw ? Number(raw) : null, quote_notes: opt(fd, "quote_notes", 2000),
    quote_days: days >= 1 && days <= 365 ? days : null, updated_at: new Date().toISOString(),
  }).eq("id", id);
  if (error) return { error: "Não foi possível salvar." };
  refresh();
  return { ok: true, message: "Salvo." };
}

/** Excluir sem perder (dá para desfazer). */
export async function deleteCustomRequest(fd: FormData) {
  const { supabase } = await requireSales("/comercial/personalizados");
  const id = String(fd.get("id") ?? "");
  if (!uuid.safeParse(id).success) return;
  await supabase.from("sales_custom_requests").update({ deleted_at: fd.get("restore") === "1" ? null : new Date().toISOString() }).eq("id", id);
  refresh();
}

/* ---------- Vendedor (link /v/[token]) ---------- */

async function repContext(fd: FormData) {
  const { repFromToken } = await import("@/lib/sales");
  const { adminClient } = await import("@/lib/supabase/admin");
  const token = String(fd.get("t") ?? "");
  const rep = await repFromToken(token);
  const admin = adminClient();
  if (!rep || !admin) return null;
  return { token, rep, admin };
}
const BAD_LINK = "El enlace no es válido o venció. Pida uno nuevo al administrador.";

export async function repSaveCustomRequest(_: CustomState, fd: FormData): Promise<CustomState> {
  const c = await repContext(fd);
  if (!c) return { error: BAD_LINK };
  const f = fields(fd, true);
  if ("error" in f) return { error: f.error };
  const visitId = String(fd.get("visit") ?? "");
  if (!uuid.safeParse(visitId).success) return { error: BAD_LINK };
  const { data: visit } = await c.admin.from("sales_visits").select("id, deal_id, deleted_at").eq("id", visitId).eq("rep_id", c.rep.id).maybeSingle();
  if (!visit || visit.deleted_at) return { error: BAD_LINK };
  const { data, error } = await c.admin.from("sales_custom_requests")
    .insert({ ...f.row, visit_id: visit.id, deal_id: visit.deal_id, rep_id: c.rep.id, author_name: c.rep.name })
    .select("id").single();
  if (error || !data) return { error: "No se pudo guardar. Intente de nuevo." };
  refresh(c.token);
  return { ok: true, id: data.id, message: "Pedido enviado." };
}

export async function repAddCustomPhoto(fd: FormData): Promise<CustomState> {
  const c = await repContext(fd);
  if (!c) return { error: BAD_LINK };
  const id = String(fd.get("request_id") ?? "");
  if (!uuid.safeParse(id).success) return { error: BAD_LINK };
  // Só nos pedidos que o próprio vendedor criou
  const { data: req } = await c.admin.from("sales_custom_requests").select("id").eq("id", id).eq("rep_id", c.rep.id).maybeSingle();
  if (!req) return { error: BAD_LINK };
  const p = await photoBytes(fd.get("photo"));
  if (!p) return { error: "No se pudo leer la foto. Pruebe con otra." };
  const { count } = await c.admin.from("sales_custom_request_photos").select("id", { count: "exact", head: true }).eq("request_id", id);
  if ((count ?? 0) >= MAX_PHOTOS) return { error: `Máximo ${MAX_PHOTOS} fotos por pedido.` };
  const path = `${id}/${randomUUID()}.${p.ext}`;
  const { error: up } = await c.admin.storage.from(CUSTOM_BUCKET).upload(path, p.bytes, { contentType: p.mime, upsert: false });
  if (up) return { error: "No se pudo enviar la foto." };
  const { error } = await c.admin.from("sales_custom_request_photos").insert({ request_id: id, storage_path: path });
  if (error) {
    await c.admin.storage.from(CUSTOM_BUCKET).remove([path]);
    return { error: "No se pudo guardar la foto." };
  }
  refresh(c.token);
  return { ok: true };
}

/* ---------- Link do orçamento para o cliente ---------- */

const hashShare = async (raw: string) => (await import("node:crypto")).createHash("sha256").update(raw).digest("hex");

/** Gera o link do orçamento (o anterior para de funcionar). Vale 30 dias. */
export async function createCustomShareLink(_: CustomState & { link?: string; waText?: string }, fd: FormData): Promise<CustomState & { link?: string; waText?: string; phone?: string | null }> {
  const { supabase } = await requireSales("/comercial/personalizados");
  const id = String(fd.get("id") ?? "");
  if (!uuid.safeParse(id).success) return { error: "Pedido inválido." };
  const { data: r } = await supabase.from("sales_custom_requests").select("business_name, contact_name, contact_phone, quote_amount, status").eq("id", id).maybeSingle();
  if (!r) return { error: "Pedido não encontrado." };
  if (!r.quote_amount) return { error: "Coloque o valor do orçamento e salve antes de gerar o link." };
  const { randomBytes } = await import("node:crypto");
  const raw = randomBytes(24).toString("base64url");
  const { error } = await supabase.from("sales_custom_requests").update({
    share_hash: await hashShare(raw), share_expires_at: new Date(Date.now() + 30 * 864e5).toISOString(),
    client_decision: null, client_decided_at: null, client_name: null, client_comment: null,
    status: ["new", "analyzing"].includes(r.status) ? "quoted" : r.status, updated_at: new Date().toISOString(),
  }).eq("id", id);
  if (error) return { error: missing(error.code) ? "Falta rodar a migração 35 no Supabase." : "Não foi possível gerar o link." };
  const { publicOrigin } = await import("@/lib/origin");
  const link = `${await publicOrigin()}/propuesta/${raw}`;
  const first = r.contact_name ? ` ${String(r.contact_name).split(/\s+/)[0]}` : "";
  const waText = `Hola${first}, le enviamos el presupuesto del sistema para ${r.business_name}.\n\nPuede verlo y aprobarlo aquí:\n${link}\n\nCualquier duda, estamos a disposición. Araújo Tech Sistemas.`;
  refresh();
  return { ok: true, link, waText, phone: r.contact_phone, message: "Link gerado. Vale 30 dias." };
}

/** Página pública: o cliente aprova ou recusa o orçamento. */
export async function clientDecideQuote(_: CustomState, fd: FormData): Promise<CustomState> {
  const { adminClient } = await import("@/lib/supabase/admin");
  const admin = adminClient();
  const token = String(fd.get("token") ?? "");
  if (!admin || token.length < 20 || token.length > 100) return { error: "El enlace no es válido." };
  const decision = fd.get("decision") === "rejected" ? "rejected" : "approved";
  const name = String(fd.get("client_name") ?? "").trim().slice(0, 120);
  if (decision === "approved" && name.length < 2) return { error: "Escriba su nombre para aprobar." };
  const { data: r } = await admin.from("sales_custom_requests").select("id, share_expires_at, client_decision, deleted_at").eq("share_hash", await hashShare(token)).maybeSingle();
  if (!r || r.deleted_at || !r.share_expires_at || new Date(r.share_expires_at).getTime() < Date.now()) return { error: "El enlace no es válido o venció. Pida uno nuevo." };
  if (r.client_decision) return { error: "Este presupuesto ya fue respondido." };
  const { error } = await admin.from("sales_custom_requests").update({
    client_decision: decision, client_decided_at: new Date().toISOString(), client_name: name || null,
    client_comment: opt(fd, "client_comment", 1000), status: decision === "approved" ? "won" : "lost", updated_at: new Date().toISOString(),
  }).eq("id", r.id).is("client_decision", null);
  if (error) return { error: "No se pudo guardar. Intente de nuevo." };
  revalidatePath(`/propuesta/${token}`);
  refresh();
  return { ok: true };
}
