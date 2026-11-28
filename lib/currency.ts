import "server-only";
import { createClient as createSupabase } from "@supabase/supabase-js";
import { isSupabaseConfigured, supabasePublicKey, supabaseUrl } from "@/lib/env";

export interface PygRate {
  /** Guaranis por 1 dólar, definido pelo administrador. */
  rate: number;
  /** Data da última atualização da cotação. */
  updatedAt: string | null;
}

/**
 * Cotação do dólar em Guaranis configurada no painel administrativo (somente exibição).
 * Sem cotação configurada (ou sem a migração 15), devolve null e os preços aparecem só em US$.
 */
export async function getPygRate(): Promise<PygRate | null> {
  if (!isSupabaseConfigured) return null;
  try {
    const supabase = createSupabase(supabaseUrl, supabasePublicKey, { auth: { persistSession: false } });
    const { data, error } = await supabase.rpc("pyg_rate");
    const row = (Array.isArray(data) ? data[0] : data) as { pyg_per_usd: number | string | null; updated_at: string | null } | null;
    if (error || !row?.pyg_per_usd) return null;
    const rate = Number(row.pyg_per_usd);
    return rate > 0 ? { rate, updatedAt: row.updated_at } : null;
  } catch {
    return null;
  }
}
