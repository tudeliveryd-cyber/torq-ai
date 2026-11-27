import { NextResponse } from "next/server";
import { createClient as createSupabase } from "@supabase/supabase-js";
import { isSupabaseConfigured, supabasePublicKey, supabaseUrl } from "@/lib/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Verificação de saúde para monitoramento (UptimeRobot, Better Stack etc.).
 * Não revela chaves nem dados: só diz se cada dependência está configurada e respondendo.
 */
export async function GET() {
  const started = Date.now();
  let database: "ok" | "error" | "not_configured" = "not_configured";
  if (isSupabaseConfigured) {
    try {
      const sb = createSupabase(supabaseUrl, supabasePublicKey, { auth: { persistSession: false } });
      const { error } = await sb.from("plans").select("id").limit(1);
      database = error ? "error" : "ok";
    } catch {
      database = "error";
    }
  }
  const body = {
    status: database === "ok" ? "ok" : "degraded",
    time: new Date().toISOString(),
    checks: {
      database,
      // OPENAI_BASE_URL só existe para testes locais; em produção deve ficar vazio
      ai: !process.env.OPENAI_API_KEY ? "not_configured" : process.env.OPENAI_BASE_URL ? "test_endpoint" : "configured",
      cleanup: process.env.CRON_SECRET && process.env.SUPABASE_SECRET_KEY ? "configured" : "not_configured",
    },
    ms: Date.now() - started,
  };
  return NextResponse.json(body, { status: database === "ok" ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
