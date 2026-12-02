import { NextResponse, type NextRequest } from "next/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { supabaseUrl } from "@/lib/env";
import { runAutoBlock } from "@/lib/sales-auto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Rotina diária do Painel Araújo Tech (Vercel Cron, 8h em Assunção): bloqueio automático de quem passou
 * da tolerância, só se estiver ligado no painel. Protegida por CRON_SECRET.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const serviceKey = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret || !serviceKey || !supabaseUrl) return NextResponse.json({ error: "not_configured" }, { status: 503 });
  if (request.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const admin = createAdminClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const r = await runAutoBlock(admin);
  return NextResponse.json(r);
}
