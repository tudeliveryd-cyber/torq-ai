import "server-only";
import { createClient as createSupabase } from "@supabase/supabase-js";
import { isSupabaseConfigured, supabasePublicKey, supabaseUrl } from "@/lib/env";
import type { Plan } from "@/lib/supabase/types";

/**
 * Valores iniciais da migração 0004, usados apenas se o banco ainda não estiver conectado
 * (ex.: site institucional publicado antes do Supabase). Com o banco conectado, valem os
 * preços e limites definidos pelo administrador.
 */
const INITIAL_PLANS: Plan[] = [
  { id: "free", name: "TORQ FREE", price_monthly_usd: 0, price_yearly_usd: 0, monthly_queries: 10, max_vehicles: 1, allow_media: false, allow_reports: false, allow_workshop: false, max_team_members: 1, description: "", active: true, sort_order: 1 },
  { id: "plus", name: "TORQ PLUS", price_monthly_usd: 7.9, price_yearly_usd: 79, monthly_queries: 150, max_vehicles: 5, allow_media: true, allow_reports: true, allow_workshop: false, max_team_members: 1, description: "", active: true, sort_order: 2 },
  { id: "pro", name: "TORQ PRO", price_monthly_usd: 19.9, price_yearly_usd: 199, monthly_queries: 600, max_vehicles: null, allow_media: true, allow_reports: true, allow_workshop: true, max_team_members: 1, description: "", active: true, sort_order: 3 },
  { id: "business", name: "TORQ BUSINESS", price_monthly_usd: 49.9, price_yearly_usd: 499, monthly_queries: null, max_vehicles: null, allow_media: true, allow_reports: true, allow_workshop: true, max_team_members: 5, description: "", active: true, sort_order: 4 },
];

/** Planos ativos, em ordem, lidos do banco (leitura pública, sem sessão). */
export async function getPublicPlans(): Promise<Plan[]> {
  if (!isSupabaseConfigured) return INITIAL_PLANS;
  try {
    const supabase = createSupabase(supabaseUrl, supabasePublicKey, { auth: { persistSession: false } });
    const { data, error } = await supabase.from("plans").select("*").eq("active", true).order("sort_order");
    if (error || !data?.length) return INITIAL_PLANS;
    return (data as Plan[]).map((p) => ({ ...p, price_monthly_usd: Number(p.price_monthly_usd), price_yearly_usd: Number(p.price_yearly_usd) }));
  } catch {
    return INITIAL_PLANS;
  }
}

/** Economia do plano anual em relação a 12 mensalidades (em %). */
export function yearlySavings(plan: Pick<Plan, "price_monthly_usd" | "price_yearly_usd">) {
  const full = plan.price_monthly_usd * 12;
  if (!full || !plan.price_yearly_usd) return 0;
  return Math.max(0, Math.round((1 - plan.price_yearly_usd / full) * 100));
}
