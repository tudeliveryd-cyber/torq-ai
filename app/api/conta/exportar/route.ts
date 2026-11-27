import { NextResponse } from "next/server";
import { createClient, getUser } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Cópia dos dados pessoais do usuário em JSON (portabilidade: LGPD art. 18 / Ley 7593/2025). */
export async function GET() {
  if (!isSupabaseConfigured) return NextResponse.json({ error: "not_configured" }, { status: 503 });
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const supabase = await createClient();
  const uid = user.id;
  const [profile, vehicles, conversations, messages, attachments, reports, subscriptions, payments] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", uid).maybeSingle(),
    supabase.from("vehicles").select("*").eq("user_id", uid),
    supabase.from("conversations").select("*").eq("user_id", uid).order("created_at"),
    supabase.from("messages").select("conversation_id, role, content, created_at").eq("user_id", uid).order("created_at").limit(50000),
    supabase.from("attachments").select("id, conversation_id, kind, mime_type, size_bytes, created_at, expires_at").eq("user_id", uid),
    supabase.from("reports").select("*").eq("user_id", uid),
    supabase.from("subscriptions").select("*").eq("user_id", uid),
    supabase.from("payments").select("*").eq("user_id", uid),
  ]);
  const body = {
    exported_at: new Date().toISOString(),
    account: { id: uid, email: user.email, created_at: user.created_at },
    profile: profile.data,
    vehicles: vehicles.data ?? [],
    conversations: conversations.data ?? [],
    messages: messages.data ?? [],
    attachments: attachments.data ?? [],
    reports: reports.data ?? [],
    subscriptions: subscriptions.data ?? [],
    payments: payments.data ?? [],
    note: "Fotos e gravações não são incluídas como arquivos; podem ser vistas e baixadas em Conta > Fotos e gravações.",
  };
  return new Response(JSON.stringify(body, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="torq-ai-meus-dados-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
