import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { adminClient } from "@/lib/supabase/admin";

/* Agenda comercial (Araújo Tech): tipos e ajudas do servidor. */

export interface SalesRep { id: string; name: string; phone: string | null; notes: string | null; active: boolean; token_hash: string | null; token_expires_at: string | null; created_at: string }
export interface SalesProduct { id: string; name: string; description: string | null; link: string | null; active: boolean; sort: number }
export interface SalesVisit {
  id: string; rep_id: string; parent_id: string | null; root_id: string | null; kind: "visit" | "call" | "whatsapp";
  business_name: string; contact_name: string | null; contact_phone: string | null; address: string | null; city: string | null; maps_url: string | null;
  scheduled_at: string; product_ids: string[]; instructions: string | null;
  status: "scheduled" | "done" | "not_done" | "canceled"; interest: "high" | "medium" | "low" | "none" | null; result_notes: string | null;
  reported_at: string | null; created_at: string; updated_at: string;
}
export interface SalesLog { id: number; visit_id: string; actor: "admin" | "rep"; action: string; detail: string | null; created_at: string }

/** Link novo do vendedor: o texto vai no link; o banco guarda só o resumo SHA-256. */
export function newRepToken() {
  const raw = randomBytes(24).toString("base64url");
  return { raw, hash: hashRepToken(raw) };
}
export const hashRepToken = (raw: string) => createHash("sha256").update(raw).digest("hex");

/** Vendedor dono do link (ativo e dentro do prazo), ou null. Usa a chave do servidor. */
export async function repFromToken(raw: string): Promise<SalesRep | null> {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(raw)) return null;
  const admin = adminClient();
  if (!admin) return null;
  const { data } = await admin.from("sales_reps").select("*").eq("token_hash", hashRepToken(raw)).maybeSingle();
  const rep = data as SalesRep | null;
  if (!rep || !rep.active || !rep.token_expires_at || new Date(rep.token_expires_at).getTime() < Date.now()) return null;
  return rep;
}

/** Paraguai: UTC-3 o ano todo. "2026-12-01" + "14:30" → instante. */
export function asuncionInstant(date: string, time: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const d = new Date(`${date}T${time}:00-03:00`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
/** Data (AAAA-MM-DD) e hora (HH:MM) em Asunción de um instante. */
export function asuncionParts(iso: string) {
  const d = new Date(new Date(iso).getTime() - 3 * 3600e3).toISOString();
  return { date: d.slice(0, 10), time: d.slice(11, 16) };
}
export const todayAsuncion = () => asuncionParts(new Date().toISOString()).date;

/** Endereço para abrir no mapa (link informado, ou busca pelo endereço). */
export function mapsLink(v: Pick<SalesVisit, "maps_url" | "address" | "city" | "business_name">) {
  if (v.maps_url) return v.maps_url;
  const q = [v.address, v.city].filter(Boolean).join(", ");
  return q ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}` : null;
}
