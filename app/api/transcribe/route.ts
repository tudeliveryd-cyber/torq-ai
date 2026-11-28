import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { toFile } from "openai";
import { createClient, getProfile, getUser } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { getLocale } from "@/lib/i18n/server";
import { getOpenAI, isOpenAIConfigured, TRANSCRIBE_MODEL } from "@/lib/ai/openai";
import { classifyAiError, clientErrorCode } from "@/lib/ai/errors";
import { reportAiFailure } from "@/lib/ai/report-failure";
import { countLastMinute, getPlanFeatures, TRANSCRIPTIONS_PER_MINUTE } from "@/lib/usage";
import { ATTACHMENTS_BUCKET, AUDIO_MAX_BYTES, AUDIO_MAX_SECONDS, AUDIO_MIME, audioExtension, baseMime } from "@/lib/media/config";
import { sniffAudio } from "@/lib/media/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });

/** Vocabulário que ajuda a transcrição a acertar termos de mecânica. */
const KEYWORDS = [
  "OBD2", "scanner", "injeção eletrônica", "sonda lambda", "bobina", "vela de ignição", "corpo de borboleta",
  "marcha lenta", "arrefecimento", "eletroventilador", "embreagem", "câmbio", "turbina", "intercooler",
  "bico injetor", "correia dentada", "tensor", "rolamento", "pastilha", "disco de freio", "amortecedor",
  "bandeja", "pivô", "terminal de direção", "homocinética", "alternador", "motor de arranque", "flex", "etanol",
  "nafta", "diésel", "chapa", "taller", "ralentí", "bujía", "inyector", "embrague", "radiador",
];

/**
 * Ditado por voz: transcreve a gravação e guarda o áudio no armazenamento privado do usuário.
 * Recebe multipart/form-data com "audio" (arquivo) e "durationMs".
 */
export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured || !isOpenAIConfigured()) return fail("not_configured", 503);
  const user = await getUser();
  if (!user) return fail("unauthorized", 401);
  if ((await getProfile())?.suspended) return fail("account_suspended", 403);

  const supabase = await createClient();
  const { allowMedia } = await getPlanFeatures(supabase, user.id);
  if (!allowMedia) return fail("plan_required", 403);
  if ((await countLastMinute(supabase, user.id, "transcription")) >= TRANSCRIPTIONS_PER_MINUTE) return fail("rate_limited", 429);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("invalid", 400);
  }
  const file = form.get("audio");
  const durationMs = Number(form.get("durationMs") ?? 0);
  if (!(file instanceof Blob) || file.size === 0) return fail("invalid", 400);
  if (file.size > AUDIO_MAX_BYTES || durationMs > AUDIO_MAX_SECONDS * 1000 + 2000) return fail("too_long", 400);

  const mime = baseMime(file.type || "audio/webm");
  if (!(AUDIO_MIME as readonly string[]).includes(mime)) return fail("unsupported_format", 400);
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!sniffAudio(bytes)) return fail("unsupported_format", 400);

  // 1. Transcrição (nada é gravado se falhar)
  const locale = await getLocale();
  let text = "";
  try {
    const ext = audioExtension(mime);
    const request = {
      model: TRANSCRIBE_MODEL,
      file: await toFile(bytes, `ditado.${ext}`, { type: mime }),
      prompt:
        locale === "es"
          ? "Mecánico o taller describe un problema de un vehículo en español o portugués."
          : "Mecânico ou oficina descrevendo um problema de veículo, em português ou espanhol.",
    };
    const result = await getOpenAI().audio.transcriptions.create(request, {
      body: { ...request, keywords: KEYWORDS, languages: ["pt", "es"] },
    });
    text = (typeof result === "string" ? result : (result as { text?: string }).text ?? "").trim();
  } catch (err) {
    const failure = classifyAiError(err);
    await reportAiFailure("Falha na transcrição do ditado", failure);
    const code = clientErrorCode(failure.kind);
    return fail(code, code === "service_unavailable" ? 503 : 502);
  }
  if (!text) return fail("no_speech", 422);

  // 2. Guarda a gravação (privada, prazo de 12 meses). Se falhar, o texto ainda é devolvido.
  const id = randomUUID();
  const path = `${user.id}/${id}.${audioExtension(mime)}`;
  let attachment: { id: string; durationMs: number } | null = null;
  const { error: rowError } = await supabase.from("attachments").insert({
    id,
    kind: "audio",
    storage_path: path,
    mime_type: mime,
    size_bytes: bytes.length,
    duration_ms: Math.max(0, Math.min(Math.round(durationMs), AUDIO_MAX_SECONDS * 1000)),
    transcript: text.slice(0, 8000),
  });
  if (!rowError) {
    const { error: upError } = await supabase.storage.from(ATTACHMENTS_BUCKET).upload(path, bytes, { contentType: mime, upsert: false });
    if (upError) {
      await supabase.from("attachments").delete().eq("id", id);
      console.error("[TORQ AI] Falha ao guardar a gravação no Storage:", upError.message);
    } else {
      await supabase.from("attachments").update({ uploaded: true }).eq("id", id);
      attachment = { id, durationMs: Math.round(durationMs) };
    }
  }
  await supabase.from("usage_events").insert({
    kind: "transcription",
    model: TRANSCRIBE_MODEL,
    audio_seconds: Math.max(1, Math.round(durationMs / 1000)),
  });

  return NextResponse.json({ text, attachment }, { headers: { "Cache-Control": "no-store" } });
}
