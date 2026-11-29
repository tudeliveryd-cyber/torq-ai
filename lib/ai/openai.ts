import "server-only";
import crypto from "node:crypto";
import OpenAI from "openai";

/**
 * Cliente da OpenAI. Só existe no servidor: este arquivo importa "server-only",
 * então qualquer tentativa de usá-lo em um componente do navegador quebra o build.
 */
export const OPENAI_MODEL = process.env.OPENAI_MODEL || "gpt-6.2-sol";
export const DIAGNOSIS_MODEL = process.env.OPENAI_DIAGNOSIS_MODEL || OPENAI_MODEL;
/** Modelo de transcrição do ditado por voz. */
export const TRANSCRIBE_MODEL = process.env.OPENAI_TRANSCRIBE_MODEL || "gpt-transcribe";
/** Modelo que ouve a gravação do ruído do veículo (entrada de áudio, saída de texto). */
export const NOISE_MODEL = process.env.OPENAI_NOISE_MODEL || "gpt-audio";

type Effort = "low" | "medium" | "high";
const efforts: Effort[] = ["low", "medium", "high"];
const envEffort = process.env.OPENAI_REASONING_EFFORT as Effort | undefined;
/** Esforço de raciocínio das respostas do chat (mais alto = mais preciso e mais lento). */
export const REASONING_EFFORT: Effort = envEffort && efforts.includes(envEffort) ? envEffort : "low";

export function isOpenAIConfigured() {
  return Boolean(process.env.OPENAI_API_KEY);
}

let client: OpenAI | null = null;

export function getOpenAI() {
  if (!process.env.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY não configurada");
  client ??= new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: 120_000, maxRetries: 1 });
  return client;
}

/** Identificador anônimo do usuário enviado à OpenAI para detecção de abuso (sem dados pessoais). */
export function safetyId(userId: string) {
  return crypto.createHash("sha256").update(`torq:${userId}`).digest("hex").slice(0, 32);
}
