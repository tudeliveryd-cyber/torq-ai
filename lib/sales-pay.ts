import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { billingStatus, chargeStage, todayAsuncion, type SalesClient } from "@/lib/sales";

const monthPt = (period: string) => new Intl.DateTimeFormat("pt-BR", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${period}T12:00:00Z`)).replace(".", "");
type ChargeRow = { id: string; client_id: string; period: string; amount: number; status: string; provider_ref: string | null };

/**
 * Pagamento confirmado pelo Pagopar: marca a cobrança como paga, registra o mês como pago
 * e, se o cliente estava bloqueado e saiu do "para bloquear", desbloqueia aqui e no sistema dele.
 * Idempotente: um aviso repetido não faz nada de novo.
 */
export async function chargePaid(db: SupabaseClient, ch: ChargeRow, who = "Pagopar"): Promise<string> {
  if (ch.status === "paid") return "já estava pago";
  const now = new Date().toISOString();
  const { data: upd } = await db.from("sales_charges").update({ status: "paid", paid_at: now, error: null }).eq("id", ch.id).neq("status", "paid").select("id");
  if (!upd?.length) return "já estava pago";
  const { error } = await db.from("sales_client_payments").insert({ client_id: ch.client_id, period: ch.period, amount: ch.amount, note: "Pago pelo Pagopar" });
  if (error && error.code !== "23505") return `erro ao registrar o pagamento: ${error.message}`;
  await db.from("sales_client_log").insert({ client_id: ch.client_id, actor_name: who, action: "paid", detail: `${monthPt(ch.period)} · Gs. ${Number(ch.amount).toLocaleString("es-PY")} (link de pagamento)` });
  const { data: c } = await db.from("sales_clients").select("*").eq("id", ch.client_id).maybeSingle();
  if (!c || !(c as SalesClient).blocked_at) return "pago";
  const { data: pays } = await db.from("sales_client_payments").select("period").eq("client_id", ch.client_id).limit(2000);
  const st = billingStatus(c as SalesClient, new Set((pays ?? []).map((p: { period: string }) => p.period)), todayAsuncion());
  if (chargeStage({ ...(c as SalesClient), blocked_at: null }, st.days).stage === "to_block") return "pago (ainda há meses em atraso)";
  const { error: e2 } = await db.from("sales_clients").update({ blocked_at: null, blocked_by: null, block_reason: null, updated_at: now }).eq("id", ch.client_id);
  if (e2) return "pago";
  await db.from("sales_client_log").insert({ client_id: ch.client_id, actor_name: who, action: "unblocked", detail: "Desbloqueado pelo pagamento" });
  const { setBlockedInSystem } = await import("@/lib/connectors/block");
  const r = await setBlockedInSystem(c as SalesClient, false);
  if (r?.ok) {
    await db.from("sales_clients").update({ sync_state: "ok", sync_error: null, sync_at: now, ...(r.linkRef ? { link_ref: r.linkRef } : {}) }).eq("id", ch.client_id);
    await db.from("sales_client_log").insert({ client_id: ch.client_id, actor_name: who, action: "system_unblocked", detail: `Liberado no ${r.label}` });
  } else if (r && !r.ok) {
    await db.from("sales_clients").update({ sync_state: "error", sync_error: r.error.slice(0, 300), sync_at: now }).eq("id", ch.client_id);
    await db.from("sales_client_log").insert({ client_id: ch.client_id, actor_name: who, action: "system_error", detail: r.error.slice(0, 500) });
  }
  return "pago e desbloqueado";
}

/** Pagamento estornado no Pagopar: a cobrança volta para pendente e o mês deixa de estar pago. */
export async function chargeReversed(db: SupabaseClient, ch: ChargeRow, who = "Pagopar"): Promise<string> {
  if (ch.status !== "paid") return "nada a desfazer";
  await db.from("sales_charges").update({ status: "canceled", error: "Pagamento estornado no Pagopar" }).eq("id", ch.id);
  await db.from("sales_client_payments").delete().eq("client_id", ch.client_id).eq("period", ch.period).eq("note", "Pago pelo Pagopar");
  await db.from("sales_client_log").insert({ client_id: ch.client_id, actor_name: who, action: "unpaid", detail: `${monthPt(ch.period)} · estornado no Pagopar` });
  return "estornado";
}

/** Confere no Pagopar as cobranças pendentes (para quando o aviso não chegou). */
export async function checkPendingCharges(db: SupabaseClient, limit = 50) {
  const { getPagoparOrder, pagoparKeys } = await import("@/lib/pagopar");
  if (!pagoparKeys()) return { checked: 0, paid: 0 };
  const since = new Date(Date.now() - 45 * 864e5).toISOString();
  const { data } = await db.from("sales_charges").select("*").eq("provider", "pagopar").eq("status", "pending").not("provider_ref", "is", null).gte("created_at", since).order("created_at", { ascending: false }).limit(limit);
  let paid = 0;
  for (const ch of (data ?? []) as ChargeRow[]) {
    const o = await getPagoparOrder(ch.provider_ref!);
    if (o?.pagado) { await chargePaid(db, ch); paid++; }
    else if (o?.cancelado) await db.from("sales_charges").update({ status: "canceled", error: "Vencido ou cancelado no Pagopar" }).eq("id", ch.id);
  }
  return { checked: (data ?? []).length, paid };
}

/**
 * Rotina diária: tenta de novo levar ao sistema (Central, Guía, Púlpito, TORQ...) o bloqueio ou a liberação que falhou
 * por falta de comunicação. Usa a situação atual do cliente no Painel (bloqueado ou não), então nunca desfaz uma decisão.
 */
export async function retrySystemErrors(db: SupabaseClient, limit = 50) {
  const { data } = await db.from("sales_clients").select("*").eq("sync_state", "error").not("source", "is", null).limit(limit);
  const out = { tried: 0, fixed: 0, failed: 0 };
  const { setBlockedInSystem } = await import("@/lib/connectors/block");
  for (const c of (data ?? []) as SalesClient[]) {
    out.tried++;
    const blocked = !!c.blocked_at;
    const r = await setBlockedInSystem(c, blocked).catch((e) => ({ ok: false as const, error: e instanceof Error ? e.message : "erro" }));
    const at = new Date().toISOString();
    if (r?.ok) {
      out.fixed++;
      await db.from("sales_clients").update({ sync_state: "ok", sync_error: null, sync_at: at, ...(r.linkRef ? { link_ref: r.linkRef } : {}) }).eq("id", c.id);
      await db.from("sales_client_log").insert({ client_id: c.id, actor_name: "Rotina diária", action: blocked ? "system_blocked" : "system_unblocked", detail: `${blocked ? "Bloqueado" : "Liberado"} no ${r.label} (nova tentativa)` });
    } else if (r && !r.ok) {
      out.failed++;
      await db.from("sales_clients").update({ sync_error: r.error.slice(0, 300), sync_at: at }).eq("id", c.id);
    }
  }
  return out;
}
