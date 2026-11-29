"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient, requireUser } from "@/lib/supabase/server";
import { getMyWorkshop, numTag, shopMoney, shopVehicleLabel, usageUnit, workshopError, workshopTz, zonedToUtc } from "@/lib/workshop";
import { fuelTypes, vehicleCategories } from "@/lib/supabase/types";
import { parseMoney } from "@/lib/money";
import { pickerClients, type PickerClient } from "@/lib/workshop-search";
import { publicOrigin } from "@/lib/origin";
import { getDictionary } from "@/lib/i18n/server";
import { fmt } from "@/lib/i18n/format";
import { waLink } from "@/lib/whatsapp";
import { quotePath } from "@/lib/quote-link";

export interface WsState {
  ok?: boolean;
  error?: string;
  /** Aviso que pode ser confirmado: o próximo envio do formulário salva mesmo assim (B7). */
  confirm?: boolean;
}

const opt = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional();
const optInt = (min: number, max: number) =>
  z.preprocess((v) => (v === "" || v == null ? null : String(v).replace(/[.\s,]/g, "")), z.coerce.number().int().min(min).max(max).nullable());
const uuid = z.string().uuid();

const formObj = (fd: FormData) => Object.fromEntries([...fd.entries()].map(([k, v]) => [k, typeof v === "string" ? v : ""]));

async function ctx() {
  await requireUser("/oficina");
  const supabase = await createClient();
  const mine = await getMyWorkshop();
  return { supabase, ws: mine?.workshop ?? null, isOwner: mine?.role === "owner" };
}

const refresh = () => revalidatePath("/oficina", "layout");

// ---------- Oficina ----------
const workshopSchema = z.object({
  name: z.string().trim().min(2).max(120),
  legal_id: opt(30),
  phone: opt(30),
  email: opt(120),
  address: opt(200),
  city: opt(80),
  country: z.enum(["PY", "BR", "AR", "UY", "BO", "OTHER"]),
  currency: z.enum(["PYG", "BRL", "USD"]),
});

export async function saveWorkshop(_: WsState, fd: FormData): Promise<WsState> {
  const { supabase, ws } = await ctx();
  const mine = await getMyWorkshop();
  if (ws && mine?.role !== "owner") return { error: "not_owner" };
  const parsed = workshopSchema.safeParse(formObj(fd));
  if (!parsed.success) return { error: "invalid" };
  const { error } = ws
    ? await supabase.from("workshops").update(parsed.data).eq("id", ws.id)
    : await supabase.from("workshops").insert(parsed.data);
  if (error) return { error: workshopError(error.message) };
  if (!ws) {
    // E2: a oficina nova começa com as especialidades da conta do responsável (sem a migração 16, a função não existe e nada muda)
    const { getProfile, getUser } = await import("@/lib/supabase/server");
    const [profile, user] = await Promise.all([getProfile(), getUser()]);
    const specs = (profile as { specialties?: string[] | null } | null)?.specialties;
    const { data: created } = user ? await supabase.from("workshops").select("id").eq("owner_id", user.id).maybeSingle() : { data: null };
    if (specs?.length && created?.id) {
      const { error: e } = await supabase.rpc("set_workshop_specialties", { p_workshop: created.id, p_specialties: specs });
      if (e) console.warn("[TORQ AI] especialidades da oficina nova:", e.message);
    }
  }
  refresh();
  return { ok: true };
}

export async function addMember(_: WsState, fd: FormData): Promise<WsState> {
  const { supabase } = await ctx();
  const email = z.string().trim().email().safeParse(fd.get("email"));
  if (!email.success) return { error: "user_not_found" };
  const { error } = await supabase.rpc("workshop_add_member", { p_email: email.data });
  if (error) return { error: workshopError(error.message) };
  refresh();
  return { ok: true };
}

/** Convidado aceita ou recusa o convite para a equipe. */
export async function respondInvite(id: string, accept: boolean): Promise<WsState> {
  await requireUser("/painel");
  if (!uuid.safeParse(id).success) return { error: "invalid_invite" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("workshop_invite_respond", { p_invite: id, p_accept: accept });
  if (error) return { error: workshopError(error.message) };
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Dono cancela um convite ainda não respondido. */
export async function cancelInvite(id: string) {
  const { supabase } = await ctx();
  if (!uuid.safeParse(id).success) return;
  await supabase.rpc("workshop_invite_cancel", { p_invite: id });
  refresh();
}

export async function removeMember(userId: string) {
  const { supabase, ws } = await ctx();
  if (!ws || !uuid.safeParse(userId).success) return;
  await supabase.from("workshop_members").delete().eq("workshop_id", ws.id).eq("user_id", userId).eq("role", "staff");
  refresh();
}

/** Integrante da equipe sai da oficina. */
export async function leaveWorkshop() {
  const { supabase, ws } = await ctx();
  const user = await requireUser("/oficina");
  if (!ws) return;
  await supabase.from("workshop_members").delete().eq("workshop_id", ws.id).eq("user_id", user.id).eq("role", "staff");
  revalidatePath("/", "layout");
  redirect("/painel");
}

// ---------- Clientes ----------
const clientSchema = z.object({
  id: uuid.optional().or(z.literal("")),
  name: z.string().trim().min(2).max(120),
  phone: opt(30),
  email: opt(120),
  document: opt(30),
  notes: opt(1000),
});

const digits = (v: string | null | undefined) => (v ?? "").replace(/\D/g, "");
/** Segundo envio do mesmo formulário depois do aviso de duplicidade (B7). */
const confirmed = (fd: FormData) => fd.get("confirm_duplicate") === "1";

export async function saveClient(_: WsState, fd: FormData): Promise<WsState> {
  const { supabase, ws } = await ctx();
  if (!ws) return { error: "plan_required" };
  const parsed = clientSchema.safeParse(formObj(fd));
  if (!parsed.success) return { error: "invalid" };
  const { id, ...data } = parsed.data;
  // B7: avisa quando já existe cliente com o mesmo nome e telefone
  if (!confirmed(fd) && data.phone) {
    const { data: same } = await supabase.from("clients").select("id, phone").eq("workshop_id", ws.id).ilike("name", data.name.replace(/[%_\\]/g, (c) => `\\${c}`)).limit(20);
    if ((same ?? []).some((c) => c.id !== id && digits(c.phone) !== "" && digits(c.phone) === digits(data.phone))) return { error: "duplicate_client", confirm: true };
  }
  if (id) {
    const { error } = await supabase.from("clients").update(data).eq("id", id);
    if (error) return { error: workshopError(error.message) };
    refresh();
    return { ok: true };
  }
  const { data: row, error } = await supabase.from("clients").insert({ ...data, workshop_id: ws.id }).select("id").single();
  if (error || !row) return { error: workshopError(error?.message) };
  refresh();
  redirect(`/oficina/clientes/${row.id}`);
}

export async function deleteClient(id: string): Promise<WsState> {
  const { supabase, isOwner } = await ctx();
  if (!uuid.safeParse(id).success) return { error: "invalid" };
  // Exclusões são do responsável (a regra também está no banco, migração 13)
  if (!isOwner) return { error: "owner_only" };
  const { error } = await supabase.from("clients").delete().eq("id", id);
  if (error) return { error: workshopError(error.message) };
  refresh();
  redirect("/oficina/clientes");
}

/** Busca de clientes para os seletores de Nova OS e Agenda (nome, telefone, documento ou placa). */
export async function searchPickerClients(q: string): Promise<PickerClient[]> {
  const { supabase, ws } = await ctx();
  if (!ws || typeof q !== "string") return [];
  const { clients } = await pickerClients(supabase, ws.id, { q: q.slice(0, 60), limit: 30 });
  return clients;
}

// ---------- Veículos dos clientes ----------
const vehicleSchema = z.object({
  id: uuid.optional().or(z.literal("")),
  client_id: uuid,
  category: z.enum(vehicleCategories as [string, ...string[]]).catch("car"),
  make: z.string().trim().min(1).max(40),
  model: z.string().trim().min(1).max(60),
  year: optInt(1950, new Date().getFullYear() + 1),
  engine: opt(40),
  fuel: z
    .enum(fuelTypes as [string, ...string[]])
    .or(z.literal(""))
    .transform((v) => (v === "" ? null : v)),
  mileage: optInt(0, 3_000_000),
  plate: opt(12).transform((v) => (v ? v.toUpperCase() : v)),
  vin: opt(20).transform((v) => (v ? v.toUpperCase() : v)),
  notes: opt(1000),
});

export async function saveShopVehicle(_: WsState, fd: FormData): Promise<WsState> {
  const { supabase, ws } = await ctx();
  if (!ws) return { error: "plan_required" };
  const parsed = vehicleSchema.safeParse(formObj(fd));
  if (!parsed.success) return { error: "invalid" };
  const { id, ...data } = parsed.data;
  // B7: avisa quando a placa já está cadastrada na oficina
  if (!confirmed(fd) && data.plate) {
    const plate = data.plate.replace(/[\s-]/g, "");
    const { data: same } = await supabase.from("shop_vehicles").select("id, plate").eq("workshop_id", ws.id).ilike("plate", `%${plate.slice(-3)}%`).limit(50);
    if ((same ?? []).some((v) => v.id !== id && (v.plate ?? "").replace(/[\s-]/g, "").toUpperCase() === plate)) return { error: "duplicate_plate", confirm: true };
  }
  const { error } = id
    ? await supabase.from("shop_vehicles").update(data).eq("id", id)
    : await supabase.from("shop_vehicles").insert({ ...data, workshop_id: ws.id });
  if (error) return { error: workshopError(error.message) };
  refresh();
  return { ok: true };
}

/** Exclui um veículo do cliente (só o responsável; com OS vinculada, o banco recusa). */
export async function deleteShopVehicle(id: string): Promise<WsState> {
  const { supabase, isOwner } = await ctx();
  if (!uuid.safeParse(id).success) return { error: "invalid" };
  if (!isOwner) return { error: "owner_only" };
  const { data: v } = await supabase.from("shop_vehicles").select("client_id").eq("id", id).maybeSingle();
  if (!v) return { error: "invalid" };
  const { error } = await supabase.from("shop_vehicles").delete().eq("id", id);
  if (error) return { error: workshopError(error.message) };
  refresh();
  redirect(`/oficina/clientes/${v.client_id}`);
}

// ---------- Ordens de serviço ----------
const orderSchema = z.object({
  client_id: uuid,
  vehicle_id: uuid,
  complaint: opt(2000),
  mileage: optInt(0, 3_000_000),
  conversation_id: uuid.optional().or(z.literal("")).transform((v) => v || null),
});

export async function createOrder(_: WsState, fd: FormData): Promise<WsState> {
  const { supabase, ws } = await ctx();
  if (!ws) return { error: "plan_required" };
  const parsed = orderSchema.safeParse(formObj(fd));
  if (!parsed.success) return { error: "invalid" };
  const { data: row, error } = await supabase
    .from("service_orders")
    .insert({ ...parsed.data, workshop_id: ws.id, number: 0 })
    .select("id")
    .single();
  if (error || !row) return { error: workshopError(error?.message) };
  if (parsed.data.mileage) await supabase.from("shop_vehicles").update({ mileage: parsed.data.mileage }).eq("id", parsed.data.vehicle_id);
  refresh();
  redirect(`/oficina/os/${row.id}`);
}

const orderUpdateSchema = z.object({
  id: uuid,
  status: z.enum(["open", "in_progress", "waiting_parts", "ready", "delivered", "canceled"]),
  complaint: opt(2000),
  diagnosis: opt(4000),
  notes: opt(2000),
  mileage: optInt(0, 3_000_000),
  conversation_id: uuid.optional().or(z.literal("")).transform((v) => v || null),
  // Próxima revisão (migração 21). Ausentes no formulário = não mexe.
  next_service_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal("")).optional().transform((v) => (v === undefined ? undefined : v || null)),
  next_service_km: z.string().optional().transform((v, c) => {
    if (v === undefined) return undefined;
    const t = v.replace(/\D/g, "");
    if (!t) return null;
    const n = Number(t);
    if (n > 3_000_000) { c.addIssue({ code: "custom" }); return z.NEVER; }
    return n;
  }),
  next_service_prev: z.string().optional(),
});

export async function updateOrder(_: WsState, fd: FormData): Promise<WsState> {
  const { supabase } = await ctx();
  const parsed = orderUpdateSchema.safeParse(formObj(fd));
  if (!parsed.success) return { error: "invalid" };
  const { id, next_service_prev, ...data } = parsed.data;
  // Mudou a data ou o km da próxima revisão: o lembrete volta a valer
  const nextChanged = data.next_service_date !== undefined && `${data.next_service_date ?? ""}|${data.next_service_km ?? ""}` !== (next_service_prev ?? "");
  const { error } = await supabase.from("service_orders").update(nextChanged ? { ...data, next_service_notified_at: null } : data).eq("id", id);
  if (error) return { error: workshopError(error.message) };
  refresh();
  return { ok: true };
}

type WaOrder = {
  id: string; number: number; total: number; status: string; next_service_km: number | null;
  clients: { name: string; phone: string | null } | null;
  shop_vehicles: { make: string; model: string; year: number | null; plate: string | null; category: string | null } | null;
};

async function loadWaOrder(id: string) {
  const { supabase, ws } = await ctx();
  if (!ws || !uuid.safeParse(id).success) return null;
  const { data } = await supabase
    .from("service_orders")
    .select("id, number, total, status, next_service_km, clients(name, phone), shop_vehicles(make, model, year, plate, category)")
    .eq("id", id)
    .eq("workshop_id", ws.id)
    .maybeSingle();
  const o = data as unknown as WaOrder | null;
  if (!o?.clients || !o.shop_vehicles) return null;
  return { supabase, ws, o, first: o.clients.name.trim().split(/\s+/)[0], vehicle: shopVehicleLabel(o.shop_vehicles) };
}

/** Gera o link do orçamento (aprovação pelo cliente) e abre o WhatsApp com a mensagem pronta. */
export async function sendQuoteWhatsapp(id: string) {
  const x = await loadWaOrder(id);
  if (!x) return;
  const { error, data: token } = await x.supabase.rpc("share_quote", { p_order: id });
  if (error || !token) redirect(`/oficina/os/${id}?erro=${workshopError(error?.message)}`);
  const { t, locale } = await getDictionary();
  const text = fmt(t.app.workshop.share.quoteMsg, {
    client: x.first, workshop: x.ws.name, n: x.o.number, vehicle: x.vehicle,
    total: shopMoney(Number(x.o.total), x.ws.currency, locale), link: `${await publicOrigin()}${quotePath(x.ws.name, token as string)}`,
  });
  refresh();
  redirect(waLink(text, x.o.clients!.phone, x.ws.country));
}

/** Avisa o cliente que o veículo está pronto (abre o WhatsApp; nada é gravado). */
export async function readyWhatsapp(id: string) {
  const x = await loadWaOrder(id);
  if (!x) return;
  const { t, locale } = await getDictionary();
  const text = fmt(t.app.workshop.share.readyMsg, { client: x.first, workshop: x.ws.name, vehicle: x.vehicle, total: shopMoney(Number(x.o.total), x.ws.currency, locale) });
  redirect(waLink(text, x.o.clients!.phone, x.ws.country));
}

/** Lembrete de revisão: registra que o cliente foi avisado e abre o WhatsApp com a mensagem pronta. */
export async function returnWhatsapp(id: string) {
  const x = await loadWaOrder(id);
  if (!x) return;
  await x.supabase.from("service_orders").update({ next_service_notified_at: new Date().toISOString() }).eq("id", id);
  const { t, locale } = await getDictionary();
  const r = t.app.workshop.returns;
  const km = x.o.next_service_km != null ? fmt(r.msgKm, { km: `${x.o.next_service_km.toLocaleString(numTag(locale))} ${usageUnit(x.o.shop_vehicles!.category)}` }) : "";
  const text = fmt(r.msg, { client: x.first, workshop: x.ws.name, vehicle: x.vehicle, km });
  refresh();
  redirect(waLink(text, x.o.clients!.phone, x.ws.country));
}

const itemSchema = z.object({
  order_id: uuid,
  kind: z.enum(["labor", "part"]),
  description: z.string().trim().min(1).max(200),
  quantity: z.coerce.number().positive().max(100000),
  unit_price: z.preprocess((v) => parseMoney(String(v ?? "")), z.number().min(0).max(1e12)),
});

export async function addOrderItem(_: WsState, fd: FormData): Promise<WsState> {
  const { supabase, ws } = await ctx();
  if (!ws) return { error: "plan_required" };
  const parsed = itemSchema.safeParse(formObj(fd));
  if (!parsed.success) return { error: "invalid" };
  const { error } = await supabase.from("service_order_items").insert({ ...parsed.data, workshop_id: ws.id });
  if (error) return { error: workshopError(error.message) };
  refresh();
  return { ok: true };
}

const itemUpdateSchema = itemSchema.omit({ order_id: true }).extend({ id: uuid });

/** Corrige um item já lançado (OS entregue ou cancelada continua travada pelo banco). */
export async function updateOrderItem(_: WsState, fd: FormData): Promise<WsState> {
  const { supabase, ws } = await ctx();
  if (!ws) return { error: "plan_required" };
  const parsed = itemUpdateSchema.safeParse(formObj(fd));
  if (!parsed.success) return { error: "invalid" };
  const { id, ...data } = parsed.data;
  const { data: rows, error } = await supabase.from("service_order_items").update(data).eq("id", id).select("order_id");
  if (error) return { error: workshopError(error.message) };
  if (!rows?.length) return { error: "plan_required" };
  refresh();
  redirect(`/oficina/os/${rows[0].order_id}`);
}

/** Exclui uma OS lançada por engano (só o responsável; OS entregue não pode ser excluída). */
export async function deleteOrder(id: string): Promise<WsState> {
  const { supabase, isOwner } = await ctx();
  if (!uuid.safeParse(id).success) return { error: "invalid" };
  if (!isOwner) return { error: "owner_only" };
  const { data: o } = await supabase.from("service_orders").select("status").eq("id", id).maybeSingle();
  if (!o) return { error: "invalid" };
  if (o.status === "delivered") return { error: "order_delivered" };
  const { data: rows, error } = await supabase.from("service_orders").delete().eq("id", id).select("id");
  if (error) return { error: workshopError(error.message) };
  if (!rows?.length) return { error: "owner_only" };
  refresh();
  redirect("/oficina/os");
}

export async function removeOrderItem(id: string) {
  const { supabase } = await ctx();
  if (!uuid.safeParse(id).success) return;
  await supabase.from("service_order_items").delete().eq("id", id);
  refresh();
}

// ---------- Agenda ----------
const apptSchema = z.object({
  title: z.string().trim().min(1).max(120),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  start: z.string().regex(/^\d{2}:\d{2}$/),
  duration: z.coerce.number().int().min(15).max(720),
  client_id: uuid.optional().or(z.literal("")).transform((v) => v || null),
  vehicle_id: uuid.optional().or(z.literal("")).transform((v) => v || null),
  notes: opt(1000),
});

/** B7: existe outro serviço (não cancelado) no mesmo horário? */
async function overlaps(supabase: Awaited<ReturnType<typeof createClient>>, workshopId: string, starts: Date, ends: Date, exceptId?: string) {
  const { data } = await supabase
    .from("appointments")
    .select("id, status")
    .eq("workshop_id", workshopId)
    .lt("starts_at", ends.toISOString())
    .gt("ends_at", starts.toISOString())
    .limit(50);
  return (data ?? []).some((a) => a.id !== exceptId && a.status !== "canceled" && a.status !== "no_show");
}

export async function createAppointment(_: WsState, fd: FormData): Promise<WsState> {
  const { supabase, ws } = await ctx();
  if (!ws) return { error: "plan_required" };
  const parsed = apptSchema.safeParse(formObj(fd));
  if (!parsed.success) return { error: "invalid" };
  const d = parsed.data;
  // Data e hora informadas no fuso da oficina -> UTC
  const starts = zonedToUtc(d.date, d.start, workshopTz(ws.country));
  const ends = new Date(starts.getTime() + d.duration * 60000);
  if (!confirmed(fd) && (await overlaps(supabase, ws.id, starts, ends))) return { error: "appointment_overlap", confirm: true };
  const { error } = await supabase.from("appointments").insert({
    workshop_id: ws.id,
    title: d.title,
    client_id: d.client_id,
    vehicle_id: d.vehicle_id,
    notes: d.notes ?? null,
    starts_at: starts.toISOString(),
    ends_at: ends.toISOString(),
  });
  if (error) return { error: workshopError(error.message) };
  refresh();
  return { ok: true };
}

/** Remarca ou corrige um agendamento (data, horário, duração, cliente, título, observações). */
export async function updateAppointment(_: WsState, fd: FormData): Promise<WsState> {
  const { supabase, ws } = await ctx();
  if (!ws) return { error: "plan_required" };
  const id = String(fd.get("id") ?? "");
  const parsed = apptSchema.safeParse(formObj(fd));
  if (!uuid.safeParse(id).success || !parsed.success) return { error: "invalid" };
  const d = parsed.data;
  const starts = zonedToUtc(d.date, d.start, workshopTz(ws.country));
  const ends = new Date(starts.getTime() + d.duration * 60000);
  if (!confirmed(fd) && (await overlaps(supabase, ws.id, starts, ends, id))) return { error: "appointment_overlap", confirm: true };
  const { data: rows, error } = await supabase
    .from("appointments")
    .update({ title: d.title, client_id: d.client_id, vehicle_id: d.vehicle_id, notes: d.notes ?? null, starts_at: starts.toISOString(), ends_at: ends.toISOString() })
    .eq("id", id)
    .select("id");
  if (error) return { error: workshopError(error.message) };
  if (!rows?.length) return { error: "plan_required" };
  refresh();
  return { ok: true };
}

/** Exclui um agendamento (só o responsável). */
export async function deleteAppointment(id: string): Promise<WsState> {
  const { supabase, isOwner } = await ctx();
  if (!uuid.safeParse(id).success) return { error: "invalid" };
  if (!isOwner) return { error: "owner_only" };
  const { error } = await supabase.from("appointments").delete().eq("id", id);
  if (error) return { error: workshopError(error.message) };
  refresh();
  return { ok: true };
}

export async function setAppointmentStatus(id: string, status: string) {
  const { supabase } = await ctx();
  if (!uuid.safeParse(id).success || !["scheduled", "confirmed", "done", "canceled", "no_show"].includes(status)) return;
  await supabase.from("appointments").update({ status }).eq("id", id);
  refresh();
}

/** E2: especialidades da oficina (somente o responsável). Precisa da migração 16. */
export async function updateWorkshopSpecialties(_: { ok?: boolean; error?: "required" | "generic" }, formData: FormData): Promise<{ ok?: boolean; error?: "required" | "generic" }> {
  await requireUser("/oficina/configuracoes");
  const { parseSpecialties } = await import("@/lib/specialties");
  const specialties = parseSpecialties(formData.getAll("specialties"));
  if (!specialties.length) return { error: "required" };
  const mine = await getMyWorkshop();
  if (!mine?.workshop || mine.role !== "owner") return { error: "generic" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_workshop_specialties", { p_workshop: mine.workshop.id, p_specialties: specialties });
  if (error) {
    console.error("[TORQ AI] especialidades da oficina:", error.message);
    return { error: "generic" };
  }
  revalidatePath("/oficina", "layout");
  return { ok: true };
}

/** E2: especialidades de um membro da equipe. Sem nenhuma marcada (ou "segue a oficina"), volta a seguir a oficina. */
export async function updateMemberSpecialties(_: { ok?: boolean; error?: "required" | "generic" }, formData: FormData): Promise<{ ok?: boolean; error?: "required" | "generic" }> {
  await requireUser("/oficina/configuracoes");
  const { parseSpecialties } = await import("@/lib/specialties");
  const member = uuid.safeParse(formData.get("memberId"));
  if (!member.success) return { error: "generic" };
  const inherit = formData.get("inherit") === "1";
  const specialties = inherit ? [] : parseSpecialties(formData.getAll("specialties"));
  if (!inherit && !specialties.length) return { error: "required" };
  const mine = await getMyWorkshop();
  if (!mine?.workshop || mine.role !== "owner") return { error: "generic" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_member_specialties", { p_workshop: mine.workshop.id, p_user: member.data, p_specialties: inherit ? null : specialties });
  if (error) {
    console.error("[TORQ AI] especialidades do membro:", error.message);
    return { error: "generic" };
  }
  revalidatePath("/oficina", "layout");
  return { ok: true };
}

/** Logo da oficina para o PDF (somente o dono). PNG ou JPEG até 300 KB, guardado como imagem embutida. */
export async function saveWorkshopLogo(_: WsState, fd: FormData): Promise<WsState> {
  const { supabase, ws } = await ctx();
  const mine = await getMyWorkshop();
  if (!ws || mine?.role !== "owner") return { error: "not_owner" };
  // A tela já reduz a imagem no celular e envia como texto (logo_data); o arquivo direto continua aceito
  const raw = fd.get("logo_data");
  let bytes: Buffer;
  if (typeof raw === "string" && raw) {
    const m = /^data:image\/(?:png|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(raw);
    if (!m) return { error: "logo_invalid" };
    bytes = Buffer.from(m[1], "base64");
  } else {
    const file = fd.get("logo");
    if (!(file instanceof File) || file.size === 0) return { error: "logo_invalid" };
    if (file.size > 300 * 1024) return { error: "logo_too_big" };
    bytes = Buffer.from(await file.arrayBuffer());
  }
  if (bytes.length === 0) return { error: "logo_invalid" };
  if (bytes.length > 300 * 1024) return { error: "logo_too_big" };
  // Confere pelo conteúdo, não só pela extensão
  const mime = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 ? "image/png" : bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff ? "image/jpeg" : null;
  if (!mime) return { error: "logo_invalid" };
  const data = `data:${mime};base64,${bytes.toString("base64")}`;
  const { error } = await supabase.from("workshop_logos").upsert({ workshop_id: ws.id, data, updated_at: new Date().toISOString() });
  if (error) return { error: workshopError(error.message) };
  refresh();
  return { ok: true };
}

export async function removeWorkshopLogo(): Promise<WsState> {
  const { supabase, ws } = await ctx();
  const mine = await getMyWorkshop();
  if (!ws || mine?.role !== "owner") return { error: "not_owner" };
  const { error } = await supabase.from("workshop_logos").delete().eq("workshop_id", ws.id);
  if (error) return { error: workshopError(error.message) };
  refresh();
  return { ok: true };
}

// ---------- Pagamentos da OS ----------
const paymentSchema = z.object({
  order_id: uuid,
  amount: z.preprocess((v) => parseMoney(String(v ?? "")), z.number().positive().max(1e12)),
  method: z.enum(["cash", "transfer", "card", "other"]),
  paid_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  note: opt(200),
});

export async function addOrderPayment(_: WsState, fd: FormData): Promise<WsState> {
  const { supabase, ws } = await ctx();
  if (!ws) return { error: "plan_required" };
  const parsed = paymentSchema.safeParse(formObj(fd));
  if (!parsed.success) return { error: "invalid" };
  const { error } = await supabase.from("service_order_payments").insert({ ...parsed.data, workshop_id: ws.id });
  if (error) return { error: workshopError(error.message) };
  refresh();
  return { ok: true };
}

/** Exclui um pagamento lançado por engano (só o responsável; regra também no banco). */
export async function removeOrderPayment(id: string) {
  const { supabase, isOwner } = await ctx();
  if (!isOwner || !uuid.safeParse(id).success) return;
  await supabase.from("service_order_payments").delete().eq("id", id);
  refresh();
}

// ---------- Fotos da OS ----------
const PHOTO_BUCKET = "order-photos";

/** Recebe uma foto já reduzida no celular (JPEG/PNG/WebP até 1 MB) e guarda na pasta privada da oficina. */
export async function uploadOrderPhoto(fd: FormData): Promise<WsState> {
  const { supabase, ws } = await ctx();
  if (!ws) return { error: "plan_required" };
  const orderId = String(fd.get("order_id") ?? "");
  const file = fd.get("photo");
  if (!uuid.safeParse(orderId).success || !(file instanceof File) || file.size === 0) return { error: "invalid" };
  if (file.size > 1024 * 1024) return { error: "invalid" };
  const bytes = Buffer.from(await file.arrayBuffer());
  const mime = bytes[0] === 0xff && bytes[1] === 0xd8 ? "image/jpeg" : bytes[0] === 0x89 && bytes[1] === 0x50 ? "image/png" : bytes.subarray(8, 12).toString() === "WEBP" ? "image/webp" : null;
  if (!mime) return { error: "invalid" };
  const { count } = await supabase.from("service_order_photos").select("id", { count: "exact", head: true }).eq("order_id", orderId);
  if ((count ?? 0) >= 8) return { error: "photo_limit" };
  const ext = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
  const path = `${ws.id}/${orderId}/${crypto.randomUUID()}.${ext}`;
  const { error: upErr } = await supabase.storage.from(PHOTO_BUCKET).upload(path, bytes, { contentType: mime, upsert: false });
  if (upErr) return { error: "generic" };
  const { error } = await supabase.from("service_order_photos").insert({ order_id: orderId, workshop_id: ws.id, storage_path: path });
  if (error) {
    await supabase.storage.from(PHOTO_BUCKET).remove([path]);
    return { error: workshopError(error.message) };
  }
  refresh();
  return { ok: true };
}

export async function toggleOrderPhoto(id: string, show: boolean) {
  const { supabase } = await ctx();
  if (!uuid.safeParse(id).success) return;
  await supabase.from("service_order_photos").update({ show_client: show }).eq("id", id);
  refresh();
}

export async function removeOrderPhoto(id: string) {
  const { supabase } = await ctx();
  if (!uuid.safeParse(id).success) return;
  const { data } = await supabase.from("service_order_photos").select("storage_path").eq("id", id).maybeSingle();
  if (!data) return;
  const { error } = await supabase.from("service_order_photos").delete().eq("id", id);
  if (!error) await supabase.storage.from(PHOTO_BUCKET).remove([data.storage_path]);
  refresh();
}
