import { NextResponse, type NextRequest } from "next/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { supabaseUrl } from "@/lib/env";
import { ATTACHMENTS_BUCKET } from "@/lib/media/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const BATCH = 500;

/**
 * Rotina diária (Vercel Cron): executa a cobrança (renovação, atraso, bloqueio) e apaga do armazenamento as fotos e gravações
 * com prazo de guarda vencido (12 meses ou exclusão pedida pelo usuário) e
 * os envios abandonados há mais de 24 horas, e os registros técnicos com mais de 90 dias.
 *
 * Protegida por CRON_SECRET. Usa a chave secreta do Supabase SOMENTE aqui, no servidor.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const serviceKey = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret || !serviceKey || !supabaseUrl) {
    return NextResponse.json({ error: "not_configured" }, { status: 503 });
  }
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const now = new Date();
  const dayAgo = new Date(now.getTime() - 24 * 3600 * 1000).toISOString();

  const [{ data: expired }, { data: abandoned }] = await Promise.all([
    admin.from("attachments").select("id, storage_path").lte("expires_at", now.toISOString()).limit(BATCH),
    admin.from("attachments").select("id, storage_path").is("message_id", null).lt("created_at", dayAgo).limit(BATCH),
  ]);

  // Rotina de cobrança: renovações, atrasos, bloqueios e pedidos abandonados
  const { data: billing, error: billingError } = await admin.rpc("billing_run_daily");
  if (billingError) console.error("[TORQ AI] Rotina de cobrança falhou:", billingError.message);
  // Lembretes de renovação por e-mail (só com RESEND_API_KEY configurada)
  const { sendRenewalReminders } = await import("@/lib/email");
  const reminders = await sendRenewalReminders().catch(() => 0);

  // Registros técnicos: guardados por 90 dias (Política de privacidade)
  const { data: oldLogs } = await admin
    .from("app_events")
    .delete()
    .lt("created_at", new Date(now.getTime() - 90 * 24 * 3600 * 1000).toISOString())
    .select("id");
  const logs = oldLogs?.length ?? 0;

  const rows = new Map<string, string>();
  for (const r of [...(expired ?? []), ...(abandoned ?? [])] as { id: string; storage_path: string }[]) rows.set(r.id, r.storage_path);
  if (!rows.size) return NextResponse.json({ removed: 0, billing, logs, reminders });

  const { error: storageError } = await admin.storage.from(ATTACHMENTS_BUCKET).remove([...rows.values()]);
  if (storageError) {
    console.error("[TORQ AI] Limpeza: falha ao remover arquivos:", storageError.message);
    return NextResponse.json({ error: "storage_failed" }, { status: 500 });
  }
  const { data: deleted } = await admin.from("attachments").delete().in("id", [...rows.keys()]).select("id");
  console.log(`[TORQ AI] Limpeza: ${deleted?.length ?? 0} arquivo(s) removido(s).`);
  return NextResponse.json({ removed: deleted?.length ?? 0, billing, logs, reminders });
}
