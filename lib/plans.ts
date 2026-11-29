import "server-only";
import { createClient as createSupabase } from "@supabase/supabase-js";
import { isSupabaseConfigured, supabasePublicKey, supabaseUrl } from "@/lib/env";
import type { Plan } from "@/lib/supabase/types";

/**
 * Valores iniciais da migração 17 (oferta em dólar), usados apenas se o banco ainda não estiver conectado
 * (ex.: site institucional publicado antes do Supabase). Com o banco conectado, valem os
 * preços e limites definidos pelo administrador.
 */
const INITIAL_PLANS: Plan[] = [
  { id: "motos", name: "TORQ MOTOS", price_monthly_usd: 39, price_semiannual_usd: 214.5, price_yearly_usd: 390, monthly_queries: 100, max_vehicles: null, allow_media: true, allow_reports: true, allow_workshop: true, allow_heavy: false, max_team_members: 1, account_types: ["mechanic", "workshop"], segment: "light", description: "", active: true, sort_order: 10, specialties: ["motos"], auto_pricing: true, public_listed: true, quota_unit: "diagnosis" },
  { id: "moto_carro", name: "TORQ MOTO + CARRO", price_monthly_usd: 85, price_semiannual_usd: 467.5, price_yearly_usd: 850, monthly_queries: 200, max_vehicles: null, allow_media: true, allow_reports: true, allow_workshop: true, allow_heavy: false, max_team_members: 2, account_types: ["mechanic", "workshop"], segment: "light", description: "", active: true, sort_order: 11, specialties: ["motos", "carros"], auto_pricing: true, public_listed: true, quota_unit: "diagnosis" },
  { id: "carros", name: "TORQ CARROS", price_monthly_usd: 70, price_semiannual_usd: 385.0, price_yearly_usd: 700, monthly_queries: 200, max_vehicles: null, allow_media: true, allow_reports: true, allow_workshop: true, allow_heavy: false, max_team_members: 1, account_types: ["mechanic", "workshop"], segment: "light", description: "", active: true, sort_order: 12, specialties: ["carros"], auto_pricing: true, public_listed: true, quota_unit: "diagnosis" },
  { id: "caminhoes", name: "TORQ CAMINHÕES", price_monthly_usd: 105, price_semiannual_usd: 577.5, price_yearly_usd: 1050, monthly_queries: 300, max_vehicles: null, allow_media: true, allow_reports: true, allow_workshop: true, allow_heavy: true, max_team_members: 2, account_types: ["mechanic", "workshop"], segment: "heavy", description: "", active: true, sort_order: 13, specialties: ["caminhoes"], auto_pricing: true, public_listed: true, quota_unit: "diagnosis" },
  { id: "multi", name: "TORQ MULTI", price_monthly_usd: 110, price_semiannual_usd: 605.0, price_yearly_usd: 1100, monthly_queries: 350, max_vehicles: null, allow_media: true, allow_reports: true, allow_workshop: true, allow_heavy: true, max_team_members: 3, account_types: ["mechanic", "workshop"], segment: "heavy", description: "", active: true, sort_order: 14, specialties: ["carros", "caminhoes"], auto_pricing: true, public_listed: true, quota_unit: "diagnosis" },
  { id: "maquinas", name: "TORQ MÁQUINAS", price_monthly_usd: 125, price_semiannual_usd: 687.5, price_yearly_usd: 1250, monthly_queries: 300, max_vehicles: null, allow_media: true, allow_reports: true, allow_workshop: true, allow_heavy: true, max_team_members: 2, account_types: ["mechanic", "workshop"], segment: "heavy", description: "", active: true, sort_order: 15, specialties: ["maquinas"], auto_pricing: true, public_listed: true, quota_unit: "diagnosis" },
  { id: "heavy_plus", name: "TORQ HEAVY PLUS", price_monthly_usd: 150, price_semiannual_usd: 825.0, price_yearly_usd: 1500, monthly_queries: 500, max_vehicles: null, allow_media: true, allow_reports: true, allow_workshop: true, allow_heavy: true, max_team_members: 4, account_types: ["mechanic", "workshop"], segment: "heavy", description: "", active: true, sort_order: 16, specialties: ["caminhoes", "maquinas"], auto_pricing: true, public_listed: true, quota_unit: "diagnosis" },
  { id: "business_total", name: "TORQ BUSINESS TOTAL", price_monthly_usd: 155, price_semiannual_usd: 852.5, price_yearly_usd: 1550, monthly_queries: 600, max_vehicles: null, allow_media: true, allow_reports: true, allow_workshop: true, allow_heavy: true, max_team_members: 8, account_types: ["mechanic", "workshop"], segment: "heavy", description: "", active: true, sort_order: 17, specialties: ["motos", "carros", "caminhoes", "maquinas"], auto_pricing: true, public_listed: true, quota_unit: "diagnosis" },
];

/** Planos ativos, em ordem, lidos do banco (leitura pública, sem sessão). */
export async function getPublicPlans(): Promise<Plan[]> {
  if (!isSupabaseConfigured) return INITIAL_PLANS;
  try {
    const supabase = createSupabase(supabaseUrl, supabasePublicKey, { auth: { persistSession: false } });
    const { data, error } = await supabase.from("plans").select("*").eq("active", true).order("sort_order");
    if (error || !data?.length) return INITIAL_PLANS;
    return (data as Plan[]).map((p) => ({ ...p, price_monthly_usd: Number(p.price_monthly_usd), price_yearly_usd: Number(p.price_yearly_usd), price_semiannual_usd: p.price_semiannual_usd == null ? null : Number(p.price_semiannual_usd) }));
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

