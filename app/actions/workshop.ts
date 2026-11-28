"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient, requireUser } from "@/lib/supabase/server";
import { getMyWorkshop, workshopError, workshopTz, zonedToUtc } from "@/lib/workshop";
import { fuelTypes, vehicleCategories } from "@/lib/supabase/types";
import { parseMoney } from "@/lib/money";
import { pickerClients, type PickerClient } from "@/lib/workshop-search";

export interface WsState {
  ok?: boolean;
  error?: string;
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

export async function saveClient(_: WsState, fd: FormData): Promise<WsState> {
  const { supabase, ws } = await ctx();
  if (!ws) return { error: "plan_required" };
  const parsed = clientSchema.safeParse(formObj(fd));
  if (!parsed.success) return { error: "invalid" };
  const { id, ...data } = parsed.data;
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
  const { error } = id
    ? await supabase.from("shop_vehicles").update(data).eq("id", id)
    : await supabase.from("shop_vehicles").insert({ ...data, workshop_id: ws.id });
  if (error) return { error: workshopError(error.message) };
  refresh();
  return { ok: true };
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
});

export async function updateOrder(_: WsState, fd: FormData): Promise<WsState> {
  const { supabase } = await ctx();
  const parsed = orderUpdateSchema.safeParse(formObj(fd));
  if (!parsed.success) return { error: "invalid" };
  const { id, ...data } = parsed.data;
  const { error } = await supabase.from("service_orders").update(data).eq("id", id);
  if (error) return { error: workshopError(error.message) };
  refresh();
  return { ok: true };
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

export async function createAppointment(_: WsState, fd: FormData): Promise<WsState> {
  const { supabase, ws } = await ctx();
  if (!ws) return { error: "plan_required" };
  const parsed = apptSchema.safeParse(formObj(fd));
  if (!parsed.success) return { error: "invalid" };
  const d = parsed.data;
  // Data e hora informadas no fuso da oficina -> UTC
  const starts = zonedToUtc(d.date, d.start, workshopTz(ws.country));
  const ends = new Date(starts.getTime() + d.duration * 60000);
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

export async function setAppointmentStatus(id: string, status: string) {
  const { supabase } = await ctx();
  if (!uuid.safeParse(id).success || !["scheduled", "confirmed", "done", "canceled", "no_show"].includes(status)) return;
  await supabase.from("appointments").update({ status }).eq("id", id);
  refresh();
}
