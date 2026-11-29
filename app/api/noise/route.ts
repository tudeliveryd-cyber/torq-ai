import { NextResponse, type NextRequest } from "next/server";
import { createClient, getProfile, getUser } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { getLocale } from "@/lib/i18n/server";
import { getOpenAI, isOpenAIConfigured, NOISE_MODEL, safetyId } from "@/lib/ai/openai";
import { classifyAiError, clientErrorCode } from "@/lib/ai/errors";
import { reportAiFailure } from "@/lib/ai/report-failure";
import { countLastMinute, getPlanFeatures, TRANSCRIPTIONS_PER_MINUTE } from "@/lib/usage";
import { NOISE_MAX_BYTES, NOISE_MAX_SECONDS, NOISE_MIN_SECONDS, noiseAnalysisEnabled } from "@/lib/features";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });

const PROMPT = {
  pt: `Você ouve a gravação do ruído de um veículo (motor, transmissão, suspensão, freios etc.), feita pelo mecânico com o celular, e DESCREVE o som para ajudar no diagnóstico.
PRIMEIRO verifique se o áudio é mesmo um ruído mecânico real. Se parecer voz ou imitação feita com a boca, assobio de pessoa, música, TV, ou se não der para reconhecer um som de máquina, NÃO dê hipóteses: responda apenas "Não identifiquei um ruído mecânico real nesta gravação (parece <o que parece>). Grave de novo perto da fonte do ruído, com o motor funcionando." Na dúvida, diga que não tem certeza de que é um ruído do veículo.
Se for um ruído mecânico real, responda em português, em no máximo 6 linhas curtas, neste formato:
- Tipo de som: (ex.: batida metálica, estalo/tique, chiado agudo, assobio, zumbido, ronco grave, rangido, raspagem, falha/engasgo)
- Ritmo: (constante, intermitente, cadenciado; se acompanha a rotação quando ela muda)
- Tom: (agudo, médio, grave)
- Quando aparece: (marcha lenta, ao acelerar, ao soltar o acelerador — só se der para perceber)
- O que pode indicar: 1 a 3 hipóteses gerais, como possibilidades a confirmar
- Qualidade da gravação: (boa, com vento/vozes, muito baixa)
Regras: não afirme defeito com certeza; se não houver ruído de veículo ou a gravação estiver ruim, diga isso e peça uma nova gravação mais perto da fonte do ruído. Não invente rotação, marca ou dados que não dá para ouvir.`,
  es: `Usted escucha la grabación del ruido de un vehículo (motor, transmisión, suspensión, frenos, etc.), hecha por el mecánico con el celular, y DESCRIBE el sonido para ayudar en el diagnóstico.
PRIMERO verifique si el audio es realmente un ruido mecánico real. Si parece voz o una imitación hecha con la boca, silbido de una persona, música, TV, o si no se reconoce un sonido de máquina, NO dé hipótesis: responda solo "No identifiqué un ruido mecánico real en esta grabación (parece <lo que parece>). Grabe de nuevo cerca de la fuente del ruido, con el motor en marcha." Ante la duda, diga que no está seguro de que sea un ruido del vehículo.
Si es un ruido mecánico real, responda en español, en un máximo de 6 líneas cortas, con este formato:
- Tipo de sonido: (ej.: golpeteo metálico, chasquido/tic, chillido agudo, silbido, zumbido, ronquido grave, crujido, raspado, falla/tironeo)
- Ritmo: (constante, intermitente, cadenciado; si acompaña las revoluciones cuando cambian)
- Tono: (agudo, medio, grave)
- Cuándo aparece: (ralentí, al acelerar, al soltar el acelerador — solo si se puede percibir)
- Qué puede indicar: 1 a 3 hipótesis generales, como posibilidades a confirmar
- Calidad de la grabación: (buena, con viento/voces, muy baja)
Reglas: no afirme una falla con certeza; si no hay ruido de vehículo o la grabación es mala, dígalo y pida una nueva grabación más cerca de la fuente del ruido. No invente revoluciones, marca ni datos que no se puedan escuchar.`,
};

/**
 * Análise do ruído do veículo (recurso em teste, só na homologação).
 * Recebe multipart/form-data com "audio" (WAV mono gravado no navegador), "durationMs" e "context" (opcional).
 * Devolve uma descrição do som; nada é guardado.
 */
export async function POST(request: NextRequest) {
  if (!noiseAnalysisEnabled()) return fail("not_found", 404);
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
  const context = String(form.get("context") ?? "").slice(0, 600);
  if (!(file instanceof Blob) || file.size < 44) return fail("invalid", 400);
  if (file.size > NOISE_MAX_BYTES || durationMs > NOISE_MAX_SECONDS * 1000 + 2000) return fail("too_long", 400);
  if (durationMs < NOISE_MIN_SECONDS * 1000) return fail("too_short", 400);
  const bytes = Buffer.from(await file.arrayBuffer());
  if (bytes.toString("ascii", 0, 4) !== "RIFF" || bytes.toString("ascii", 8, 12) !== "WAVE") return fail("unsupported_format", 400);

  const locale = (await getLocale()) === "es" ? "es" : "pt";
  let text = "";
  try {
    const completion = await getOpenAI().chat.completions.create({
      model: NOISE_MODEL,
      modalities: ["text"],
      max_completion_tokens: 400,
      user: safetyId(user.id),
      messages: [
        { role: "system", content: PROMPT[locale] },
        {
          role: "user",
          content: [
            { type: "text", text: context ? (locale === "es" ? `Contexto del mecánico: ${context}` : `Contexto do mecânico: ${context}`) : locale === "es" ? "Sin contexto adicional." : "Sem contexto adicional." },
            { type: "input_audio", input_audio: { data: bytes.toString("base64"), format: "wav" } },
          ],
        },
      ],
    });
    text = (completion.choices[0]?.message?.content ?? "").trim();
  } catch (err) {
    const failure = classifyAiError(err);
    await reportAiFailure("Falha na análise do ruído", failure);
    const code = clientErrorCode(failure.kind);
    return fail(code, code === "service_unavailable" ? 503 : 502);
  }
  if (!text) return fail("no_speech", 422);

  await supabase.from("usage_events").insert({
    kind: "transcription",
    model: NOISE_MODEL,
    audio_seconds: Math.max(1, Math.round(durationMs / 1000)),
  });
  return NextResponse.json({ text: text.slice(0, 1500) }, { headers: { "Cache-Control": "no-store" } });
}
