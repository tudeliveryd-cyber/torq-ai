import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient, getProfile, getUser } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { getLocale } from "@/lib/i18n/server";
import { DIAGNOSIS_MODEL, isOpenAIConfigured } from "@/lib/ai/openai";
import { generateDiagnosis, type TranscriptMessage } from "@/lib/ai/diagnosis";
import { classifyAiError, clientErrorCode } from "@/lib/ai/errors";
import { reportAiFailure } from "@/lib/ai/report-failure";
import { beginUsage, countLastMinute, DIAGNOSES_PER_MINUTE, finishUsage, getUsage } from "@/lib/usage";
import type { Conversation, Vehicle } from "@/lib/supabase/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const bodySchema = z.object({ conversationId: z.string().uuid() });
/** Tamanho máximo de cada mensagem enviada para gerar a ficha. */
const MAX_MESSAGE_CHARS = 12000;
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

  const cached = () => NextResponse.json({ diagnosis: conversation.diagnosis, updatedAt: conversation.diagnosis_at, cached: true });
  if (conversation.diagnosis && conversation.diagnosis_at && new Date(conversation.diagnosis_at) >= new Date(last.created_at)) return cached();

  // A partir daqui há chamada paga à OpenAI: exige plano ativo, limite por minuto e uma resposta
  // real do assistente ainda sem ficha (cada resposta contabilizada dá direito a uma ficha).
  // Quando a geração não é permitida, devolve a ficha que estiver gravada AGORA (outra requisição
  // pode tê-la atualizado enquanto esta conferia).
  const current = async (orElse: () => NextResponse) => {
    const { data: now } = await supabase.from("conversations").select("diagnosis, diagnosis_at").eq("id", conversation.id).maybeSingle();
    return now?.diagnosis ? NextResponse.json({ diagnosis: now.diagnosis, updatedAt: now.diagnosis_at, cached: true }) : orElse();
  };
  // Nenhuma resposta nova desde a última ficha: não é erro, apenas não há o que gerar
  const nothingNew = () => NextResponse.json({ diagnosis: null, updatedAt: null, cached: true });
  const fresh = async () => {
    const { data: now } = await supabase.from("conversations").select("diagnosis, diagnosis_at").eq("id", conversation.id).maybeSingle();
    return now?.diagnosis && now.diagnosis_at && new Date(now.diagnosis_at) >= new Date(last.created_at)
      ? NextResponse.json({ diagnosis: now.diagnosis, updatedAt: now.diagnosis_at, cached: true })
      : null;
  };

  const usage = await getUsage(supabase, user.id);
  if (!usage) return fail("unauthorized", 401);
  if (usage.plan.id === "free") return current(() => fail("no_plan", 402));

  // Reserva no banco (sob trava por usuário): pedidos simultâneos geram uma única ficha
  const reservation = await beginUsage(supabase, "diagnosis", conversation.id);
  if (!reservation.ok) {
    if (reservation.error === "busy") {
      // Outra requisição está gerando esta mesma ficha: espera o resultado dela em vez de pagar de novo
      for (let i = 0; i < 25; i++) {
        const done = await fresh();
        if (done) return done;
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    }
    if (reservation.error === "no_plan") return current(() => fail("no_plan", 402));
    if (reservation.error === "account_suspended") return fail("account_suspended", 403);
    if (reservation.error === "rate_limited" || reservation.error === "busy") return current(() => fail("rate_limited", 429));
    return current(nothingNew);
  }
  const ticket = reservation.ticket;
  if (ticket === null) {
    // Banco ainda sem a função de reserva: conferência feita aqui (limite por minuto e uma resposta nova desde a última ficha)
    if ((await countLastMinute(supabase, user.id, "diagnosis")) >= DIAGNOSES_PER_MINUTE) return current(() => fail("rate_limited", 429));
    const lastEvent = async (kind: string) => {
      const { data } = await supabase
        .from("usage_events")
        .select("created_at")
        .eq("user_id", user.id)
        .eq("conversation_id", conversation.id)
        .eq("kind", kind)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      return (data as { created_at: string } | null)?.created_at ?? null;
    };
    const [lastReply, lastRun] = await Promise.all([lastEvent("assistant_reply"), lastEvent("diagnosis")]);
    if (!lastReply || (lastRun && new Date(lastRun) >= new Date(lastReply))) return current(nothingNew);
  }

  let vehicle: Vehicle | null = null;
  if (conversation.vehicle_id) {
    const { data } = await supabase.from("vehicles").select("*").eq("id", conversation.vehicle_id).maybeSingle();
    vehicle = (data as Vehicle | null) ?? null;
  }

  try {
    const { _usage, ...diagnosis } = await generateDiagnosis({
      // Limita o tamanho de cada mensagem enviada (o custo da chamada depende do tamanho do texto)
      transcript: messages.map(({ role, content }) => ({ role, content: content.length > MAX_MESSAGE_CHARS ? `${content.slice(0, MAX_MESSAGE_CHARS)}…` : content })),
      vehicle,
      locale: await getLocale(),
      userId: user.id,
    });
    const updatedAt = new Date().toISOString();
    await supabase
      .from("conversations")
      .update({ diagnosis, diagnosis_model: DIAGNOSIS_MODEL, diagnosis_at: updatedAt })
      .eq("id", conversation.id);
    await finishUsage(supabase, ticket, {
      success: true,
      kind: "diagnosis",
      conversationId: conversation.id,
      model: DIAGNOSIS_MODEL,
      inputTokens: _usage?.input ?? null,
      outputTokens: _usage?.output ?? null,
    });
    return NextResponse.json({ diagnosis, updatedAt, cached: false });
  } catch (err) {
    await finishUsage(supabase, ticket, { success: false });
    const failure = classifyAiError(err);
    await reportAiFailure("Falha ao gerar a ficha de diagnóstico", failure);
    const code = clientErrorCode(failure.kind);
    return fail(code, code === "service_unavailable" ? 503 : 502);
  }
}
