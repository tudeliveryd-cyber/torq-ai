import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient, getProfile, getUser } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { getLocale } from "@/lib/i18n/server";
import { DIAGNOSIS_MODEL, isOpenAIConfigured } from "@/lib/ai/openai";
import { generateDiagnosis, type TranscriptMessage } from "@/lib/ai/diagnosis";
import { classifyAiError, clientErrorCode, logAiFailure } from "@/lib/ai/errors";
import type { Conversation, Vehicle } from "@/lib/supabase/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const bodySchema = z.object({ conversationId: z.string().uuid() });
const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });

/**
 * Gera (ou devolve, se já estiver atualizada) a ficha de diagnóstico de uma conversa.
 * Só regenera quando há mensagens novas, para não gastar chamadas à toa.
 */
export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured || !isOpenAIConfigured()) return fail("not_configured", 503);
  const user = await getUser();
  if (!user) return fail("unauthorized", 401);
  if ((await getProfile())?.suspended) return fail("account_suspended", 403);

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("invalid", 400);

  const supabase = await createClient();
  const { data: conv } = await supabase.from("conversations").select("*").eq("id", parsed.data.conversationId).maybeSingle();
  if (!conv) return fail("not_found", 404);
  const conversation = conv as Conversation;

  const { data: msgs } = await supabase
    .from("messages")
    .select("id, role, content, created_at")
    .eq("conversation_id", conversation.id)
    .order("created_at", { ascending: false })
    .limit(40);
  const { data: imgs } = await supabase.from("attachments").select("message_id").eq("conversation_id", conversation.id).eq("kind", "image");
  const photoCount = new Map<string, number>();
  for (const a of (imgs ?? []) as { message_id: string | null }[]) if (a.message_id) photoCount.set(a.message_id, (photoCount.get(a.message_id) ?? 0) + 1);
  const messages = ((msgs ?? []) as (TranscriptMessage & { id: string; created_at: string })[]).reverse().map((m) => ({
    ...m,
    content: photoCount.get(m.id) ? `${m.content}\n[${photoCount.get(m.id)} foto(s) enviada(s) nesta mensagem]` : m.content,
  }));
  const last = messages.at(-1);
  if (!last || !messages.some((m) => m.role === "assistant")) return fail("invalid", 400);

  if (conversation.diagnosis && conversation.diagnosis_at && new Date(conversation.diagnosis_at) >= new Date(last.created_at)) {
    return NextResponse.json({ diagnosis: conversation.diagnosis, updatedAt: conversation.diagnosis_at, cached: true });
  }

  let vehicle: Vehicle | null = null;
  if (conversation.vehicle_id) {
    const { data } = await supabase.from("vehicles").select("*").eq("id", conversation.vehicle_id).maybeSingle();
    vehicle = (data as Vehicle | null) ?? null;
  }

  try {
    const { _usage, ...diagnosis } = await generateDiagnosis({
      transcript: messages.map(({ role, content }) => ({ role, content })),
      vehicle,
      locale: await getLocale(),
      userId: user.id,
    });
    const updatedAt = new Date().toISOString();
    await supabase
      .from("conversations")
      .update({ diagnosis, diagnosis_model: DIAGNOSIS_MODEL, diagnosis_at: updatedAt })
      .eq("id", conversation.id);
    await supabase.from("usage_events").insert({
      kind: "diagnosis",
      conversation_id: conversation.id,
      model: DIAGNOSIS_MODEL,
      input_tokens: _usage?.input ?? null,
      output_tokens: _usage?.output ?? null,
    });
    return NextResponse.json({ diagnosis, updatedAt, cached: false });
  } catch (err) {
    const failure = classifyAiError(err);
    logAiFailure("Falha ao gerar a ficha de diagnóstico", failure);
    const code = clientErrorCode(failure.kind);
    return fail(code, code === "service_unavailable" ? 503 : 502);
  }
}
