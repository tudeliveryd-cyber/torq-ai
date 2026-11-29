import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Plan } from "@/lib/supabase/types";
import { planSpecialties } from "@/lib/specialties";

export interface Usage {
  plan: Plan;
  used: number;
  limit: number | null; // null = uso justo
  remaining: number | null;
  /** Percentual usado da cota (null = sem cota fixa). Alertas em 80% e 100%. */
  percent: number | null;
  /** Funcionário usando os diagnósticos do plano da oficina (migração 18). */
  shared?: boolean;
  sponsorName?: string | null;
  /** Diagnósticos extras pagos no ciclo, já somados ao limite (migração 20). */
  extra?: number;
  periodStart: Date;
  resetsAt: Date;
}

/** Limite de segurança mesmo para planos sem cota fixa (uso justo). */
export const FAIR_USE_MONTHLY = 3000;
/** Máximo de respostas por minuto por usuário. */
export const PER_MINUTE_LIMIT = 8;

export function currentPeriod(now = new Date()) {
  const periodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const resetsAt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return { periodStart, resetsAt };
}

/**
 * Assinatura que deixou de valer: o período pago terminou e a carência passou, ou foi
 * cancelada e chegou ao fim do período. Conferido na hora, para que o plano não continue
 * liberado enquanto a rotina diária não atualiza o cadastro.
 */
export async function subscriptionLapsed(supabase: SupabaseClient, userId: string): Promise<boolean> {
  const { data: sub } = await supabase
    .from("subscriptions")
    .select("status, current_period_end, cancel_at_period_end")
    .eq("user_id", userId)
    .in("status", ["active", "past_due"])
    .order("current_period_end", { ascending: false })
    .limit(1)
    .maybeSingle();
  const row = sub as { current_period_end: string | null; cancel_at_period_end: boolean | null } | null;
  if (!row?.current_period_end) return false;
  const end = new Date(row.current_period_end).getTime();
  if (end > Date.now()) return false;
  if (row.cancel_at_period_end) return true;
  const { data: settings } = await supabase.from("billing_settings").select("grace_days").eq("id", 1).maybeSingle();
  const grace = Number((settings as { grace_days: number | null } | null)?.grace_days ?? 7);
  return end + grace * 86_400_000 <= Date.now();
}

/**
 * Período da cota: conta a partir do dia em que a assinatura começou (B15). Sem a função no
 * banco (migração 14 ainda não aplicada) ou sem assinatura, vale o mês do calendário.
 */
export async function usagePeriod(supabase: SupabaseClient) {
  const { data, error } = await supabase.rpc("usage_period");
  const row = Array.isArray(data) ? (data[0] as { period_start: string; period_end: string } | undefined) : undefined;
  if (error || !row) return currentPeriod();
  return { periodStart: new Date(row.period_start), resetsAt: new Date(row.period_end) };
}

type MyUsage = { plan_id: string; shared: boolean; used: number; period_start: string; period_end: string; sponsor_name: string | null; extra?: number };

/**
 * Uso pelo banco (migração 18): plano que vale para a pessoa (o próprio ou o da oficina, nos planos
 * novos) e a cota do mês somando a equipe. Sem a função, devolve null e vale a conta antiga.
 */
async function myUsage(supabase: SupabaseClient): Promise<MyUsage | null> {
  const { data, error } = await supabase.rpc("my_usage");
  if (error || !data || typeof data !== "object") return null;
  return data as MyUsage;
}

export async function getUsage(supabase: SupabaseClient, userId: string): Promise<Usage | null> {
  const mine = await myUsage(supabase);
  if (mine?.plan_id) {
    const [{ data: planRow }, lapsed] = await Promise.all([
      supabase.from("plans").select("*").eq("id", mine.plan_id).maybeSingle(),
      mine.shared ? Promise.resolve(false) : subscriptionLapsed(supabase, userId),
    ]);
    let plan = planRow as Plan | null;
    if (plan) {
      if (lapsed && plan.id !== "free") {
        const { data: free } = await supabase.from("plans").select("*").eq("id", "free").maybeSingle();
        plan = (free as Plan | null) ?? { ...plan, id: "free", monthly_queries: 0, allow_media: false, allow_reports: false, allow_workshop: false, allow_heavy: false };
      }
      const used = Number(mine.used) || 0;
      const extra = plan.quota_unit === "diagnosis" ? Number(mine.extra) || 0 : 0;
      const limit = plan.monthly_queries === null ? null : plan.monthly_queries + extra;
      return {
        plan,
        used,
        limit,
        remaining: limit === null ? null : Math.max(0, limit - used),
        percent: limit ? Math.min(100, Math.round((used / limit) * 100)) : null,
        periodStart: new Date(mine.period_start),
        resetsAt: new Date(mine.period_end),
        shared: mine.shared,
        sponsorName: mine.sponsor_name,
        extra,
      };
    }
  }
  const { periodStart, resetsAt } = await usagePeriod(supabase);

  // Só contam as respostas que abriram um diagnóstico (acompanhamento é grátis, migração 17).
  // Sem a coluna no banco (migração 17 não aplicada), cada resposta conta, como antes.
  const countUsed = async (withFlag: boolean) => {
    let q = supabase
      .from("usage_events")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("kind", "assistant_reply")
      .gte("created_at", periodStart.toISOString());
    if (withFlag) q = q.eq("counts_quota", true);
    return q;
  };
  const [{ data: profile }, flagged, lapsed] = await Promise.all([
    supabase.from("profiles").select("plan_id, plans(*)").eq("id", userId).maybeSingle(),
    countUsed(true),
    subscriptionLapsed(supabase, userId),
  ]);
  const count = flagged.error ? (await countUsed(false)).count : flagged.count;

  let plan = (profile as { plans: Plan | null } | null)?.plans;
  if (!plan) return null;
  if (lapsed && plan.id !== "free") {
    // Assinatura vencida: vale a conta sem plano, mesmo que o cadastro ainda mostre o plano antigo
    const { data: free } = await supabase.from("plans").select("*").eq("id", "free").maybeSingle();
    plan = (free as Plan | null) ?? { ...plan, id: "free", monthly_queries: 0, allow_media: false, allow_reports: false, allow_workshop: false, allow_heavy: false };
  }

  const used = count ?? 0;
  const limit = plan.monthly_queries;
  return {
    plan,
    used,
    limit,
    remaining: limit === null ? null : Math.max(0, limit - used),
    percent: limit ? Math.min(100, Math.round((used / limit) * 100)) : null,
    periodStart,
    resetsAt,
  };
}

export async function countLastMinute(supabase: SupabaseClient, userId: string, kind = "assistant_reply") {
  const since = new Date(Date.now() - 60_000).toISOString();
  const { count } = await supabase
    .from("usage_events")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("kind", kind)
    .gte("created_at", since);
  return count ?? 0;
}

/** Máximo de transcrições por minuto por usuário. */
export const TRANSCRIPTIONS_PER_MINUTE = 6;
/** Máximo de fichas de diagnóstico geradas por minuto por usuário. */
export const DIAGNOSES_PER_MINUTE = 6;

export async function getPlanFeatures(supabase: SupabaseClient, userId: string) {
  // Plano que vale para a pessoa (inclui o da oficina, para funcionários)
  const mine = await myUsage(supabase);
  if (mine?.shared && mine.plan_id) {
    const { data: planRow } = await supabase.from("plans").select("*").eq("id", mine.plan_id).maybeSingle();
    const plan = planRow as Plan | null;
    return {
      allowMedia: !!plan?.allow_media,
      allowReports: !!plan?.allow_reports,
      allowHeavy: !!plan?.allow_heavy,
      planSpecialties: plan && plan.id !== "free" ? planSpecialties(plan) : null,
    };
  }
  const [{ data }, lapsed] = await Promise.all([
    supabase.from("profiles").select("plan_id, plans(*)").eq("id", userId).maybeSingle(),
    subscriptionLapsed(supabase, userId),
  ]);
  const plan = lapsed ? null : (data as { plans: Plan | null } | null)?.plans;
  return {
    allowMedia: !!plan?.allow_media,
    allowReports: !!plan?.allow_reports,
    allowHeavy: !!plan?.allow_heavy,
    /** Especialidades liberadas pelo plano (null = sem plano: vale a regra antiga dos leves). */
    planSpecialties: plan && plan.id !== "free" ? planSpecialties(plan) : null,
  };
}

export type UsageKind = "assistant_reply" | "diagnosis";
export type UsageDenied = "unauthorized" | "account_suspended" | "no_plan" | "limit_reached" | "rate_limited" | "busy" | "no_new_reply";
export type UsageReservation = { ok: true; ticket: number | null; counts?: boolean } | { ok: false; error: UsageDenied };

/**
 * Reserva uma chamada paga à IA no banco, antes de fazê-la. A reserva é feita sob trava por usuário,
 * então pedidos simultâneos não ultrapassam a cota do plano, o limite por minuto nem geram duas
 * fichas para a mesma resposta. Enquanto o banco não tiver a função (migração 12), devolve
 * ticket nulo e vale a conferência feita pelo próprio servidor.
 */
export async function beginUsage(supabase: SupabaseClient, kind: UsageKind = "assistant_reply", conversationId: string | null = null): Promise<UsageReservation> {
  const { data, error } = await supabase.rpc("usage_begin", { p_kind: kind, p_conversation: conversationId });
  if (error || !data) return { ok: true, ticket: null };
  const r = data as { ok: boolean; id?: number; error?: UsageDenied; counts?: boolean };
  // counts = false: acompanhamento grátis do mesmo diagnóstico (migração 17)
  if (r.ok && typeof r.id === "number") return { ok: true, ticket: r.id, counts: r.counts !== false };
  if (!r.ok && r.error) return { ok: false, error: r.error };
  return { ok: true, ticket: null };
}

/** Confirma a chamada reservada (com o consumo) ou a devolve quando a IA falhou. */
export async function finishUsage(
  supabase: SupabaseClient,
  ticket: number | null,
  outcome:
    | { success: true; kind?: UsageKind; conversationId: string; model: string; inputTokens: number | null; outputTokens: number | null }
    | { success: false },
) {
  if (ticket === null) {
    // Sem a função no banco: a chamada é registrada só quando deu certo (comportamento anterior)
    if (outcome.success) {
      await supabase.from("usage_events").insert({
        kind: outcome.kind ?? "assistant_reply",
        conversation_id: outcome.conversationId,
        model: outcome.model,
        input_tokens: outcome.inputTokens,
        output_tokens: outcome.outputTokens,
      });
    }
    return;
  }
  if (outcome.success) {
    await supabase.rpc("usage_finish", {
      p_id: ticket,
      p_success: true,
      p_kind: outcome.kind ?? "assistant_reply",
      p_conversation: outcome.conversationId,
      p_model: outcome.model,
      p_input_tokens: outcome.inputTokens,
      p_output_tokens: outcome.outputTokens,
    });
  } else {
    await supabase.rpc("usage_finish", { p_id: ticket, p_success: false });
  }
}
