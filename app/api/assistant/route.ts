import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import type { ResponseStreamEvent } from "openai/resources/responses/responses";
import { createClient, getProfile, getUser } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { getLocale } from "@/lib/i18n/server";
import { getOpenAI, isOpenAIConfigured, OPENAI_MODEL } from "@/lib/ai/openai";
import { buildChatRequest } from "@/lib/ai/chat";
import { classifyAiError, clientErrorCode } from "@/lib/ai/errors";
import { reportAiFailure } from "@/lib/ai/report-failure";
import { extractJ1939 } from "@/lib/obd/j1939";
import { beginUsage, countLastMinute, FAIR_USE_MONTHLY, finishUsage, getUsage, PER_MINUTE_LIMIT } from "@/lib/usage";
import { MAX_IMAGES_PER_MESSAGE } from "@/lib/media/config";
import { downloadBytes, sniffImage, type AttachmentRow } from "@/lib/media/server";
import { type Conversation, type Message, type Profile, type Vehicle } from "@/lib/supabase/types";
import { planAllowsCategory } from "@/lib/specialties";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const MAX_CHARS = 4000;
const HISTORY_LIMIT = 30;

const bodySchema = z
  .object({
    conversationId: z.string().uuid().nullish(),
    vehicleId: z.string().uuid().nullish(),
    message: z.string().trim(),
    attachmentIds: z.array(z.string().uuid()).max(MAX_IMAGES_PER_MESSAGE + 3).default([]),
  })
  .refine((b) => b.message.length > 0 || b.attachmentIds.length > 0);

type ErrorCode =
  | "not_configured"
  | "unauthorized"
  | "invalid"
  | "too_long"
  | "not_found"
  | "limit_reached"
  | "no_plan"
  | "heavy_plan_required"
  | "rate_limited"
  | "plan_required"
  | "account_suspended"
  | "attachment_invalid"
  | "too_many_images"
  | "service_unavailable"
  | "upstream_error";

const fail = (code: ErrorCode, status: number) =>
  NextResponse.json({ error: code }, { status, headers: { "Cache-Control": "no-store" } });

function titleFrom(text: string) {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > 80 ? `${clean.slice(0, 77).trimEnd()}...` : clean;
}

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured) return fail("not_configured", 503);

  const user = await getUser();
  if (!user) return fail("unauthorized", 401);
  if ((await getProfile())?.suspended) return fail("account_suspended", 403);

  let body: z.infer<typeof bodySchema>;
  try {
    const parsed = bodySchema.safeParse(await request.json());
    if (!parsed.success) return fail("invalid", 400);
    body = parsed.data;
  } catch {
    return fail("invalid", 400);
  }
  if (body.message.length > MAX_CHARS) return fail("too_long", 400);

  if (!isOpenAIConfigured()) return fail("not_configured", 503);

  const supabase = await createClient();

  // Limites do plano e limite por minuto
  const usage = await getUsage(supabase, user.id);
  if (!usage) return fail("unauthorized", 401);
  // Sem plano gratuito: conta sem plano ativo não usa o assistente
  if (usage.plan.id === "free") return fail("no_plan", 402);
  const monthlyCap = usage.limit ?? FAIR_USE_MONTHLY;
  // Planos por diagnóstico: no limite, o acompanhamento de um diagnóstico aberto continua liberado
  // (o banco decide em usage_begin). Planos antigos: cada resposta conta, bloqueia aqui.
  if (usage.used >= monthlyCap && !(usage.plan.quota_unit === "diagnosis" && body.conversationId)) return fail("limit_reached", 402);
  if ((await countLastMinute(supabase, user.id)) >= PER_MINUTE_LIMIT) return fail("rate_limited", 429);

  const locale0 = await getLocale();

  // Anexos: do próprio usuário (RLS), enviados, ainda não usados e dentro do prazo
  let attachments: AttachmentRow[] = [];
  const images: string[] = [];
  if (body.attachmentIds.length) {
    if (!usage.plan.allow_media) return fail("plan_required", 403);
    const { data } = await supabase
      .from("attachments")
      .select("*")
      .in("id", body.attachmentIds)
      .is("message_id", null)
      .eq("uploaded", true)
      .gt("expires_at", new Date().toISOString());
    attachments = (data ?? []) as AttachmentRow[];
    if (attachments.length !== new Set(body.attachmentIds).size) return fail("attachment_invalid", 400);
    const imageRows = attachments.filter((a) => a.kind === "image");
    if (imageRows.length > MAX_IMAGES_PER_MESSAGE) return fail("too_many_images", 400);
    for (const row of imageRows) {
      const bytes = await downloadBytes(supabase, row.storage_path);
      const mime = bytes && sniffImage(bytes);
      if (!bytes || !mime) return fail("attachment_invalid", 400);
      images.push(`data:${mime};base64,${Buffer.from(bytes).toString("base64")}`);
    }
  }

  // Conversa e veículo (o RLS garante que só dados do próprio usuário são encontrados)
  let conversation: Conversation;
  let createdConversation = false;
  let vehicle: Vehicle | null = null;

  if (body.conversationId) {
    const { data } = await supabase.from("conversations").select("*").eq("id", body.conversationId).maybeSingle();
    if (!data) return fail("not_found", 404);
    conversation = data as Conversation;
  } else {
    if (body.vehicleId) {
      const { data } = await supabase.from("vehicles").select("id, category").eq("id", body.vehicleId).maybeSingle();
      if (!data) return fail("not_found", 404);
      if (!planAllowsCategory(usage.plan, (data as { category?: string }).category)) return fail("heavy_plan_required", 402);
    }
    const { data, error } = await supabase
      .from("conversations")
      .insert({ title: titleFrom(body.message || (locale0 === "es" ? "Análisis de fotos" : "Análise de fotos")), vehicle_id: body.vehicleId ?? null })
      .select("*")
      .single();
    if (error || !data) return fail("upstream_error", 500);
    conversation = data as Conversation;
    createdConversation = true;
  }

  if (conversation.vehicle_id) {
    const { data } = await supabase.from("vehicles").select("*").eq("id", conversation.vehicle_id).maybeSingle();
    vehicle = (data as Vehicle | null) ?? null;
    // Tipo de veículo fora das especialidades do plano (planos antigos: pesados só no TORQ HEAVY)
    if (vehicle && !planAllowsCategory(usage.plan, vehicle.category)) return fail("heavy_plan_required", 402);
  }

  const locale = locale0;
  const messageText =
    body.message ||
    (images.length
      ? locale === "es"
        ? "Analice las fotos enviadas."
        : "Analise as fotos enviadas."
      : attachments.find((a) => a.transcript)?.transcript ?? "");

  const [{ data: history }, { data: profile }, { data: historyImages }] = await Promise.all([
    supabase
      .from("messages")
      .select("id, role, content")
      .eq("conversation_id", conversation.id)
      .order("created_at", { ascending: false })
      .limit(HISTORY_LIMIT),
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase.from("attachments").select("message_id").eq("conversation_id", conversation.id).eq("kind", "image"),
  ]);
  const imagesPerMessage = new Map<string, number>();
  for (const a of (historyImages ?? []) as { message_id: string | null }[]) {
    if (a.message_id) imagesPerMessage.set(a.message_id, (imagesPerMessage.get(a.message_id) ?? 0) + 1);
  }

  const { params, codes } = buildChatRequest({
    history: ((history ?? []) as Pick<Message, "id" | "role" | "content">[])
      .reverse()
      .map((m) => ({ role: m.role, content: m.content, images: imagesPerMessage.get(m.id) })),
    message: messageText,
    images,
    locale,
    vehicle,
    accountType: (profile as Pick<Profile, "account_type"> | null)?.account_type ?? "mechanic",
    // Planos novos: a IA trabalha com as especialidades do plano; antigos: as escolhidas pela conta
    specialties: usage.plan.specialties?.length ? usage.plan.specialties : ((profile as Pick<Profile, "specialties"> | null)?.specialties ?? null),
    allowHeavy: usage.plan.allow_heavy === true,
    planSpecialties: usage.plan.specialties ?? null,
    userId: user.id,
  });

  // Grava a mensagem do usuário
  const { data: userMessage, error: insertError } = await supabase
    .from("messages")
    .insert({
      conversation_id: conversation.id,
      role: "user",
      content: messageText,
      // Códigos OBD2 e, para o plano de pesados, códigos J1939 (SPN/FMI) citados na mensagem
      obd_codes: [
        ...codes.map((c) => c.code),
        ...(usage.plan.allow_heavy === true ? extractJ1939(messageText, locale).map((c) => (c.fmi != null ? `SPN ${c.spn} FMI ${c.fmi}` : `SPN ${c.spn}`)) : []),
      ],
    })
    .select("id")
    .single();
  if (insertError || !userMessage) {
    if (createdConversation) await supabase.from("conversations").delete().eq("id", conversation.id);
    return fail("upstream_error", 500);
  }

  // Vincula os anexos à mensagem
  if (attachments.length) {
    const { error: linkError } = await supabase
      .from("attachments")
      .update({ message_id: userMessage.id, conversation_id: conversation.id })
      .in("id", attachments.map((a) => a.id));
    if (linkError) {
      await supabase.from("messages").delete().eq("id", userMessage.id);
      if (createdConversation) await supabase.from("conversations").delete().eq("id", conversation.id);
      return fail("attachment_invalid", 400);
    }
  }

  const rollbackMessage = async () => {
    // Os anexos voltam a ficar pendentes (o usuário pode tentar de novo)
    if (attachments.length) {
      await supabase.from("attachments").update({ message_id: null, conversation_id: null }).in("id", attachments.map((a) => a.id));
    }
    await supabase.from("messages").delete().eq("id", userMessage.id);
    if (createdConversation) await supabase.from("conversations").delete().eq("id", conversation.id);
  };

  // Reserva a consulta no banco, sob trava por usuário: pedidos simultâneos não ultrapassam
  // a cota do plano nem o limite por minuto. Se a resposta falhar, a reserva é devolvida.
  const reservation = await beginUsage(supabase, "assistant_reply", conversation.id);
  if (!reservation.ok) {
    await rollbackMessage();
    const denied = reservation.error === "busy" || reservation.error === "no_new_reply" ? "rate_limited" : reservation.error;
    return fail(denied, { rate_limited: 429, account_suspended: 403, unauthorized: 401, no_plan: 402, limit_reached: 402 }[denied]);
  }
  const ticket = reservation.ticket;

  const rollback = async () => {
    await finishUsage(supabase, ticket, { success: false });
    await rollbackMessage();
  };

  let stream: AsyncIterable<ResponseStreamEvent>;
  try {
    stream = await getOpenAI().responses.create(params, { signal: request.signal });
  } catch (err) {
    const failure = classifyAiError(err);
    await reportAiFailure("Falha ao iniciar a resposta do assistente", failure);
    await rollback();
    const code = clientErrorCode(failure.kind);
    return fail(code, code === "service_unavailable" ? 503 : 502);
  }

  const encoder = new TextEncoder();
  const readable = new ReadableStream<Uint8Array>({
    async start(controller) {
      let text = "";
      let failed = false;
      let tokens: { input: number; output: number } | null = null;
      try {
        for await (const event of stream) {
          if (event.type === "response.output_text.delta" && typeof event.delta === "string" && event.delta) {
            text += event.delta;
            controller.enqueue(encoder.encode(event.delta));
          } else if (event.type === "response.failed" || event.type === "error") {
            failed = true;
            await reportAiFailure("A OpenAI encerrou a resposta com erro", { kind: "server", message: JSON.stringify(event).slice(0, 500) });
          } else if (event.type === "response.completed" && event.response?.usage) {
            tokens = { input: event.response.usage.input_tokens ?? 0, output: event.response.usage.output_tokens ?? 0 };
          } else if (event.type === "response.incomplete") {
            await reportAiFailure("Resposta incompleta (limite de tokens ou filtro)", {
              kind: "invalid_output",
              message: JSON.stringify(event.response?.incomplete_details ?? {}),
            });
          }
        }
      } catch (err) {
        // Interrompido pelo usuário ou falha no meio da resposta: guarda o que já chegou.
        if (!request.signal.aborted) await reportAiFailure("Falha durante o streaming", classifyAiError(err));
      } finally {
        const content = text.trim();
        if (content && !(failed && content.length < 20)) {
          await supabase
            .from("messages")
            .insert({ conversation_id: conversation.id, role: "assistant", content, model: OPENAI_MODEL });
          await finishUsage(supabase, ticket, {
            success: true,
            conversationId: conversation.id,
            model: OPENAI_MODEL,
            inputTokens: tokens?.input ?? null,
            outputTokens: tokens?.output ?? null,
          });
        } else {
          await rollback();
        }
        try {
          controller.close();
        } catch {
          /* conexão já encerrada */
        }
      }
    },
  });

  return new Response(readable, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Conversation-Id": conversation.id,
      "X-Conversation-Created": createdConversation ? "1" : "0",
      // 1 = esta resposta abriu um diagnóstico (conta na cota); 0 = acompanhamento grátis
      "X-Usage-Counted": reservation.counts === false ? "0" : "1",
    },
  });
}
