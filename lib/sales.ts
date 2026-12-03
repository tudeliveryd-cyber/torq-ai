import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { adminClient } from "@/lib/supabase/admin";

/* Agenda comercial (Araújo Tech): tipos e ajudas do servidor. */

export interface SalesRep { id: string; name: string; phone: string | null; notes: string | null; active: boolean; token_hash: string | null; token_expires_at: string | null; created_at: string; is_owner?: boolean }
export interface SalesProduct { id: string; name: string; description: string | null; link: string | null; active: boolean; sort: number; demo?: boolean }
export interface SalesVisit {
  id: string; rep_id: string; parent_id: string | null; root_id: string | null; kind: "visit" | "call" | "whatsapp" | "install";
  business_name: string; contact_name: string | null; contact_phone: string | null; address: string | null; city: string | null; maps_url: string | null;
  scheduled_at: string; product_ids: string[]; instructions: string | null;
  status: "scheduled" | "done" | "not_done" | "canceled"; interest: "high" | "medium" | "low" | "none" | null; result_notes: string | null;
  reported_at: string | null; created_at: string; updated_at: string;
  deal_id: string | null; did_demo: boolean; sent_proposal: boolean;
  // Migração 29: excluída (vai para "Excluídas", pode voltar), visita extra (sem agendamento) e valor.
  // Podem faltar se a migração ainda não foi rodada.
  deleted_at?: string | null; deleted_by?: string | null; delete_reason?: string | null; unscheduled?: boolean | null; amount?: number | null;
}
export interface SalesVisitVersion { id: number; visit_id: string; snapshot: Partial<SalesVisit>; changed: string[]; by_undo: boolean; undone_at: string | null; created_at: string }

/** Visita que aparece na agenda (não foi excluída). */
export const isAlive = (v: Pick<SalesVisit, "deleted_at">) => !v.deleted_at;
/**
 * Conta como atendimento feito: realizada (agendada ou extra). Uma visita realizada continua contando
 * no relatório e no histórico mesmo que tenha sido excluída da agenda.
 */
export const isAttended = (v: Pick<SalesVisit, "status">) => v.status === "done";
export interface SalesLog { id: number; visit_id: string; actor: "admin" | "rep"; actor_name: string | null; action: string; detail: string | null; created_at: string }

/** Tipos de atividade aceitos nos formulários. */
export const KINDS = ["visit", "call", "whatsapp", "install"] as const;
export const kindOf = (v: unknown) => ((KINDS as readonly string[]).includes(String(v)) ? String(v) : "visit");

export const STAGES = ["new", "visited", "negotiating", "analysis", "follow_up", "won", "lost"] as const;
export type Stage = (typeof STAGES)[number];
export interface SalesDeal {
  id: string; rep_id: string | null; business_name: string; contact_name: string | null; contact_phone: string | null; address: string | null; city: string | null;
  maps_url: string | null; stage: Stage; stage_changed_at: string; product_ids: string[]; notes: string | null; demo_at: string | null; proposal_at: string | null;
  won_at: string | null; won_rep_id: string | null; won_product_id: string | null; won_plan: string | null; won_amount: number | null;
  lost_at: string | null; lost_reason: string | null; installed_at?: string | null; demo: boolean; created_at: string; updated_at: string;
}
export interface SalesDealLog { id: number; deal_id: string; visit_id: string | null; actor: "admin" | "rep"; actor_name: string | null; from_stage: string | null; to_stage: string | null; detail: string | null; created_at: string }

export interface SalesClient {
  id: string; business_name: string; contact_name: string | null; contact_phone: string | null; city: string | null; product_id: string | null;
  plan: string | null; amount: number; start_date: string; due_day: number; status: "active" | "paused" | "canceled";
  rep_id: string | null; deal_id: string | null; visit_id: string | null; notes: string | null; demo: boolean; created_at: string;
  // Migração 26 (cobrança): podem faltar se a migração ainda não foi rodada.
  grace_days?: number | null; external_id?: string | null; blocked_at?: string | null; blocked_by?: string | null; block_reason?: string | null;
  // Migração 27 (conectores): sistema de origem, data de cadastro lá, primeiro vencimento e "falta confirmar o valor".
  source?: string | null; registered_at?: string | null; first_due?: string | null; needs_review?: boolean | null; first_extra?: number | null;
  // Migração 33: em teste até essa data (fora da cobrança até terminar o teste).
  trial_until?: string | null;
  /** Migração 39: instalação própria (sem mensalidade, cobrança, comissão nem bloqueio automático). */
  own_install?: boolean | null;
  // Migração 28: resultado do último bloqueio/liberação no sistema do cliente.
  link_ref?: string | null; sync_state?: "ok" | "error" | null; sync_error?: string | null; sync_at?: string | null;
}
export interface SalesClientLog { id: number; client_id: string; actor_name: string | null; action: "blocked" | "unblocked" | "paid" | "unpaid" | "system_blocked" | "system_unblocked" | "system_error"; detail: string | null; created_at: string }
export interface SalesPayment { id: number; client_id: string; period: string; amount: number; paid_at: string; note: string | null }

/** Data de vencimento de um mês (dia ajustado para o último dia quando o mês é mais curto). */
export function dueDateOf(period: string, dueDay: number) {
  const [y, m] = period.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${period.slice(0, 7)}-${String(Math.min(dueDay, last)).padStart(2, "0")}`;
}
const addMonth = (period: string, n: number) => {
  const [y, m] = period.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-01`;
};

/**
 * Situação de um cliente fechado: primeiro mês sem pagamento (a partir do início do contrato).
 * Devolve o vencimento em aberto, quantos dias faltam (negativo = atrasado) e quantos meses estão em aberto.
 */
export function billingStatus(c0: Pick<SalesClient, "start_date" | "due_day"> & { first_due?: string | null }, paid0: Set<string>, today: string) {
  const c = { ...c0, start_date: String(c0.start_date).slice(0, 10) };
  const paid = new Set([...paid0].map((p) => String(p).slice(0, 10)));
  // Primeiro vencimento informado (ex.: dias grátis até o dia 5 do mês seguinte): a cobrança começa nele.
  const firstDue = c0.first_due && /^\d{4}-\d{2}-\d{2}/.test(String(c0.first_due)) ? String(c0.first_due).slice(0, 10) : null;
  // Senão, primeiro vencimento no mês de início, se o dia ainda não passou; senão, no mês seguinte.
  let period = firstDue ? `${firstDue.slice(0, 7)}-01` : `${c.start_date.slice(0, 7)}-01`;
  if (!firstDue && dueDateOf(period, c.due_day) < c.start_date) period = addMonth(period, 1);
  const firstPeriod = period;
  const dueOf = (p: string) => (firstDue && p === firstPeriod ? firstDue : dueDateOf(p, c.due_day));
  let open = 0;
  let first: string | null = null;
  for (let i = 0; i < 120; i++) {
    const due = dueOf(period);
    if (!paid.has(period)) {
      if (!first) first = period;
      if (due <= today) open++;
      else break;
    }
    if (due > today && first) break;
    period = addMonth(period, 1);
  }
  const p = first ?? period;
  const due = dueOf(p);
  const days = Math.round((Date.parse(`${due}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 864e5);
  return { period: p, due, days, openMonths: open };
}

export { amountFor } from "@/lib/closing";
import { amountFor as closingAmount } from "@/lib/closing";

export const DEFAULT_GRACE = 5;
export type ChargeStage = "ok" | "soon" | "grace" | "to_block" | "blocked" | "inactive" | "trial" | "own";
/**
 * Situação de cobrança: em dia (mais de 7 dias), vence em breve (até 7 dias), em tolerância
 * (venceu há no máximo `grace_days` dias), para bloquear (passou da tolerância) ou bloqueado.
 */
export function chargeStage(c: Pick<SalesClient, "status" | "grace_days" | "blocked_at"> & { trial_until?: string | null; own_install?: boolean | null }, days: number): { stage: ChargeStage; late: number; grace: number } {
  const grace = Math.max(0, Math.min(30, Number(c.grace_days ?? DEFAULT_GRACE)));
  const late = Math.max(0, -days);
  if (c.status !== "active") return { stage: "inactive", late, grace };
  if (c.blocked_at) return { stage: "blocked", late, grace };
  // instalação própria: sempre ativa, fora da cobrança, dos lembretes e do bloqueio automático
  if (c.own_install) return { stage: "own", late: 0, grace };
  // em teste: não entra na cobrança, nos lembretes nem no bloqueio automático
  if (c.trial_until) return { stage: "trial", late: 0, grace };
  if (days > 7) return { stage: "ok", late, grace };
  if (days >= 0) return { stage: "soon", late, grace };
  if (late <= grace) return { stage: "grace", late, grace };
  return { stage: "to_block", late, grace };
}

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

export type LedgerRow = { period: string; due: string; amount: number; paidAt: string | null; paidAmount: number | null; note: string | null; status: "paid" | "pending" | "late" };
/**
 * Histórico de mensalidades de um cliente: cada mês desde o 1º vencimento até o mês em aberto
 * (e os pagos antes dele, como a mensalidade cobrada no fechamento), com vencimento, valor e situação.
 */
export function monthlyLedger(c0: Pick<SalesClient, "start_date" | "due_day" | "amount"> & { first_due?: string | null; first_extra?: number | null; trial_until?: string | null; own_install?: boolean | null },
  pays: { period: string; amount: number | string; paid_at: string; note?: string | null }[], today: string): LedgerRow[] {
  const c = { ...c0, start_date: String(c0.start_date).slice(0, 10) };
  const byPer = new Map(pays.map((p) => [String(p.period).slice(0, 10), p]));
  const firstDue = c0.first_due && /^\d{4}-\d{2}-\d{2}/.test(String(c0.first_due)) ? String(c0.first_due).slice(0, 10) : null;
  let first = firstDue ? `${firstDue.slice(0, 7)}-01` : `${c.start_date.slice(0, 7)}-01`;
  if (!firstDue && dueDateOf(first, c.due_day) < c.start_date) first = addMonth(first, 1);
  const dueOf = (p: string) => (firstDue && p === first ? firstDue : p < first ? c.start_date : dueDateOf(p, c.due_day));
  const periods = new Set<string>([...byPer.keys()]);
  if (!c0.trial_until && !c0.own_install) {
    // todos os meses já vencidos; o próximo vencimento só aparece quando nada está atrasado
    let late = false;
    for (let p = first, i = 0; i < 120; p = addMonth(p, 1), i++) {
      if (dueOf(p) > today) { if (!late) periods.add(p); break; }
      periods.add(p);
      if (!byPer.has(p) && dueOf(p) < today) late = true;
    }
  }
  return [...periods].sort().reverse().map((period) => {
    const p = byPer.get(period);
    const due = dueOf(period);
    return {
      period, due, amount: p ? Number(p.amount) || closingAmount(c0, period) : closingAmount(c0, period), paidAt: p ? p.paid_at : null, paidAmount: p ? Number(p.amount) : null, note: p?.note ?? null,
      status: p ? "paid" : due < today ? "late" : "pending",
    };
  });
}
