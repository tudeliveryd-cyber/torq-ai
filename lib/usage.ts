import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Plan } from "@/lib/supabase/types";

export interface Usage {
  plan: Plan;
  used: number;
  limit: number | null; // null = uso justo
  remaining: number | null;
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

export async function getUsage(supabase: SupabaseClient, userId: string): Promise<Usage | null> {
  const { periodStart, resetsAt } = currentPeriod();

  const [{ data: profile }, { count }] = await Promise.all([
    supabase.from("profiles").select("plan_id, plans(*)").eq("id", userId).maybeSingle(),
    supabase
      .from("usage_events")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("kind", "assistant_reply")
      .gte("created_at", periodStart.toISOString()),
  ]);

  const plan = (profile as { plans: Plan | null } | null)?.plans;
  if (!plan) return null;

  const used = count ?? 0;
  const limit = plan.monthly_queries;
  return {
    plan,
    used,
    limit,
    remaining: limit === null ? null : Math.max(0, limit - used),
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

export async function getPlanFeatures(supabase: SupabaseClient, userId: string) {
  const { data } = await supabase.from("profiles").select("plan_id, plans(allow_media, allow_reports, allow_heavy)").eq("id", userId).maybeSingle();
  const plan = (data as { plans: Pick<Plan, "allow_media" | "allow_reports" | "allow_heavy"> | null } | null)?.plans;
  return { allowMedia: !!plan?.allow_media, allowReports: !!plan?.allow_reports, allowHeavy: !!plan?.allow_heavy };
}
