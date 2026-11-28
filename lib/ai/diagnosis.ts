import "server-only";
import { DIAGNOSIS_MODEL, getOpenAI, safetyId } from "./openai";
import { vehicleContext } from "./system-prompt";
import { extractCodes } from "@/lib/obd/codes";
import { extractJ1939 } from "@/lib/obd/j1939";
import type { Diagnosis } from "./diagnosis-types";
import type { Locale } from "@/lib/i18n/config";
import type { Vehicle } from "@/lib/supabase/types";

const str = { type: "string" } as const;
const nullableStr = { type: ["string", "null"] } as const;

/** Esquema JSON estrito (Structured Outputs) do diagnóstico. */
export const diagnosisSchema = {
  type: "object",
  additionalProperties: false,
  required: ["status", "summary", "vehicle", "symptoms", "codes", "causes", "missing_info", "photo_findings", "safety", "next_step"],
  properties: {
    status: {
      type: "string",
      enum: ["collecting_info", "hypotheses", "insufficient_data", "general_question"],
      description:
        "collecting_info: o técnico ainda está fazendo perguntas. hypotheses: já há hipóteses fundamentadas. insufficient_data: não há dados suficientes para uma conclusão. general_question: dúvida técnica geral, sem diagnóstico de um defeito.",
    },
    summary: { ...str, description: "Resumo do caso em uma ou duas frases." },
    vehicle: {
      type: "object",
      additionalProperties: false,
      required: ["make", "model", "year", "engine", "fuel"],
      properties: {
        make: nullableStr,
        model: nullableStr,
        year: { type: ["integer", "null"] },
        engine: { ...nullableStr, description: "Motorização, ex.: 1.6 MSI, 2.8 diesel" },
        fuel: { ...nullableStr, description: "Combustível, se informado" },
      },
    },
    symptoms: { type: "array", items: str, description: "Sintomas relatados pelo usuário, curtos." },
    codes: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["code", "meaning"],
        properties: { code: str, meaning: str },
      },
    },
    causes: {
      type: "array",
      description: "Vazio enquanto status for collecting_info ou general_question. Ordenado do mais para o menos provável.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "likelihood", "rationale", "tests"],
        properties: {
          title: str,
          likelihood: { type: "string", enum: ["high", "medium", "low"] },
          rationale: { ...str, description: "Por que os sintomas apontam para esta causa." },
          tests: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["name", "procedure", "expected_result", "tools"],
              properties: { name: str, procedure: str, expected_result: str, tools: str },
            },
          },
        },
      },
    },
    missing_info: { type: "array", items: str, description: "Informações que faltam para concluir." },
    photo_findings: {
      type: "array",
      items: str,
      description: "O que o técnico observou nas fotos enviadas, incluindo limitações das imagens. Vazio se não houve fotos.",
    },
    safety: {
      type: "object",
      additionalProperties: false,
      required: ["level", "message"],
      properties: {
        level: { type: "string", enum: ["ok", "caution", "stop"] },
        message: { ...str, description: "Vazio se level for ok." },
      },
    },
    next_step: { ...str, description: "A próxima verificação mais útil, ou string vazia." },
  },
} as const;

export interface TranscriptMessage {
  role: "user" | "assistant";
  content: string;
}

/**
 * Lê a conversa e devolve o diagnóstico organizado. Nada é inventado aqui:
 * o modelo só pode organizar o que está na conversa.
 */
export async function generateDiagnosis({
  transcript,
  vehicle,
  locale,
  userId,
}: {
  transcript: TranscriptMessage[];
  vehicle: Vehicle | null;
  locale: Locale;
  userId: string;
}): Promise<Diagnosis & { _usage?: { input: number; output: number } }> {
  const language = locale === "es" ? "espanhol (Paraguai)" : "português do Brasil";
  const conversation = transcript
    .map((m) => `${m.role === "user" ? "CLIENTE" : "TÉCNICO TORQ AI"}:\n${m.content}`)
    .join("\n\n---\n\n");

  const response = await getOpenAI().responses.create({
    model: DIAGNOSIS_MODEL,
    reasoning: { effort: "low" },
    store: false,
    safety_identifier: safetyId(userId),
    max_output_tokens: 6000,
    instructions: `Você organiza atendimentos de diagnóstico automotivo em uma ficha técnica estruturada.
Regras:
- Use somente informações presentes na conversa. Não acrescente causas, testes ou dados que o técnico não tenha mencionado ou que não decorram diretamente do que foi dito.
- Se o técnico ainda está fazendo perguntas e não apresentou hipóteses, use status "collecting_info" e deixe "causes" vazio.
- Se o técnico disse que não há dados suficientes para concluir, use "insufficient_data" e liste o que falta em "missing_info".
- Probabilidades: use a que o técnico indicou; se ele não indicou, deduza pela ordem apresentada.
- Veículo: ${vehicle ? `use o veículo da garagem: ${vehicleContext(vehicle)}.` : "preencha apenas o que o cliente informou; use null para o que não foi dito."}
- photo_findings: só o que o técnico descreveu nas fotos (marcadas na conversa como fotos enviadas); vazio se não houve fotos.
- Escreva todos os textos em ${language}, de forma curta e técnica.`,
    input: `Conversa:\n\n${conversation}`,
    text: {
      format: { type: "json_schema", name: "torq_diagnosis", strict: true, schema: diagnosisSchema as unknown as Record<string, unknown> },
    },
  });

  if (response.status !== "completed" || !response.output_text) {
    throw new SyntaxError(
      `Ficha de diagnóstico não concluída (status: ${response.status}${response.incomplete_details?.reason ? `, motivo: ${response.incomplete_details.reason}` : ""})`,
    );
  }
  const parsed = JSON.parse(response.output_text) as Diagnosis;

  // Garante a definição SAE de referência para os códigos conhecidos
  const allText = transcript.map((m) => m.content).join("\n");
  const known = new Map(extractCodes(allText, locale).map((c) => [c.code, c]));
  // Códigos J1939 (SPN/FMI) de veículos pesados citados na conversa, com a referência do TORQ AI
  const j1939Label = (spn: number, fmi: number | null) => (fmi != null ? `SPN ${spn} FMI ${fmi}` : `SPN ${spn}`);
  const heavyKnown = new Map(
    extractJ1939(allText, locale).map((c) => [
      j1939Label(c.spn, c.fmi),
      [c.spnDef, c.fmi != null && c.fmiDef ? `FMI ${c.fmi}: ${c.fmiDef}` : null].filter(Boolean).join(" · ") || null,
    ]),
  );
  parsed.codes = parsed.codes.map((c) => {
    const heavy = /SPN\s*[:#nº°.]*\s*(\d{1,6})(?:\D{0,6}FMI\s*[:#nº°.]*\s*(\d{1,2}))?/i.exec(c.code);
    if (heavy) {
      const label = j1939Label(Number(heavy[1]), heavy[2] != null ? Number(heavy[2]) : null);
      // Sem FMI no código devolvido pela IA: usa a referência do mesmo SPN citado na conversa, se houver
      const ref = heavyKnown.get(label) ?? [...heavyKnown.entries()].find(([k]) => k.startsWith(`SPN ${heavy[1]} `) || k === `SPN ${heavy[1]}`)?.[1] ?? null;
      return { code: label, meaning: c.meaning, reference: ref, scope: undefined };
    }
    const code = c.code.toUpperCase().replace(/\s/g, "");
    const ref = known.get(code);
    return { code, meaning: c.meaning, reference: ref?.definition ?? null, scope: ref?.scope };
  });
  // Um código SPN/FMI citado pelo usuário nunca fica fora da ficha, mesmo que a IA não o liste
  for (const [label, reference] of heavyKnown) {
    if (!parsed.codes.some((c) => c.code === label)) parsed.codes.push({ code: label, meaning: "", reference, scope: undefined });
  }
  (parsed as Diagnosis & { _usage?: { input: number; output: number } })._usage = {
    input: response.usage?.input_tokens ?? 0,
    output: response.usage?.output_tokens ?? 0,
  };
  if (vehicle) {
    parsed.vehicle = { make: vehicle.make, model: vehicle.model, year: vehicle.year, engine: vehicle.engine, fuel: vehicle.fuel };
  }
  return parsed;
}
