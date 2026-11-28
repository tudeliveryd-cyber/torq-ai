import "server-only";
import { logEvent } from "@/lib/log";
import { adminHints, isConfigurationFailure, logAiFailure, type AiFailure } from "./errors";

/**
 * Registra uma falha da IA no log da hospedagem e na tabela de registros do painel
 * administrativo (Admin > Registros), para que o responsável saiba quando a OpenAI
 * recusa as chamadas (crédito esgotado, chave inválida, modelo indisponível).
 * Nunca grava o conteúdo da conversa; chaves são removidas pelo logEvent.
 */
export async function reportAiFailure(context: string, failure: AiFailure) {
  if (failure.kind === "aborted") return;
  logAiFailure(context, failure);
  await logEvent(isConfigurationFailure(failure.kind) ? "error" : "warn", "ia", `${context}: ${adminHints[failure.kind]}`, {
    kind: failure.kind,
    status: failure.status ?? null,
    code: failure.code ?? null,
    detail: failure.message.slice(0, 300),
  });
}
