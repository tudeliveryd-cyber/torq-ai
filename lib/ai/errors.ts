import OpenAI from "openai";

/**
 * Classificação das falhas da OpenAI. O usuário final nunca vê detalhes técnicos;
 * o servidor registra a causa exata no log para o administrador.
 */
export type AiFailureKind =
  | "auth" // chave inválida ou revogada
  | "permission" // chave sem permissão para o modelo/projeto
  | "quota" // sem créditos
  | "rate_limit" // limite de requisições por minuto
  | "model" // modelo inexistente ou indisponível para a conta
  | "bad_request" // parâmetro recusado pela API
  | "server" // erro interno da OpenAI
  | "timeout"
  | "network"
  | "aborted" // usuário interrompeu
  | "invalid_output" // resposta incompleta ou fora do formato esperado
  | "unknown";

export interface AiFailure {
  kind: AiFailureKind;
  status?: number;
  code?: string | null;
  message: string;
}

export function classifyAiError(err: unknown): AiFailure {
  if (err instanceof OpenAI.APIUserAbortError) return { kind: "aborted", message: "aborted" };
  if (err instanceof OpenAI.APIConnectionTimeoutError) return { kind: "timeout", message: err.message };
  if (err instanceof OpenAI.APIConnectionError) return { kind: "network", message: err.message };
  if (err instanceof OpenAI.APIError) {
    const base = { status: err.status ?? undefined, code: err.code, message: err.message };
    const code = err.code ?? "";
    if (err.status === 401) return { kind: "auth", ...base };
    if (err.status === 403) return { kind: "permission", ...base };
    if (err.status === 404 || code === "model_not_found") return { kind: "model", ...base };
    if (err.status === 429) return { kind: code === "insufficient_quota" ? "quota" : "rate_limit", ...base };
    if (err.status === 400) return { kind: "bad_request", ...base };
    if ((err.status ?? 0) >= 500) return { kind: "server", ...base };
    return { kind: "unknown", ...base };
  }
  if (err instanceof SyntaxError) return { kind: "invalid_output", message: err.message };
  return { kind: "unknown", message: err instanceof Error ? err.message : String(err) };
}

/** Falhas de configuração (precisam do administrador) x falhas temporárias. */
export function isConfigurationFailure(kind: AiFailureKind) {
  return kind === "auth" || kind === "permission" || kind === "quota" || kind === "model" || kind === "bad_request";
}

/** Código de erro enviado ao navegador. */
export function clientErrorCode(kind: AiFailureKind): "service_unavailable" | "upstream_error" {
  return isConfigurationFailure(kind) ? "service_unavailable" : "upstream_error";
}

/** Orientação em português para o administrador (logs e scripts de verificação). */
export const adminHints: Record<AiFailureKind, string> = {
  auth: "Chave da OpenAI inválida ou revogada. Confira OPENAI_API_KEY (sem espaços ou aspas) e gere uma nova chave se necessário.",
  permission: "A chave não tem permissão para este modelo ou projeto. Verifique as permissões da chave e do projeto no painel da OpenAI.",
  quota: "Conta da OpenAI sem créditos. Adicione créditos em platform.openai.com > Settings > Billing.",
  rate_limit: "Limite de requisições por minuto da OpenAI atingido. Aguarde ou aumente o limite (Settings > Limits).",
  model: "Modelo não encontrado ou indisponível para esta conta. Confira OPENAI_MODEL ou use outro modelo disponível.",
  bad_request: "A OpenAI recusou algum parâmetro da requisição. Veja a mensagem completa no log.",
  server: "Erro temporário nos servidores da OpenAI. Tente novamente em instantes.",
  timeout: "A OpenAI demorou demais para responder. Tente novamente; se persistir, use OPENAI_REASONING_EFFORT=low.",
  network: "Sem conexão com api.openai.com. Verifique a internet, firewall ou proxy do servidor.",
  aborted: "Requisição interrompida pelo usuário.",
  invalid_output: "A resposta da IA veio incompleta ou fora do formato esperado.",
  unknown: "Erro inesperado. Veja a mensagem completa no log.",
};

export function logAiFailure(context: string, failure: AiFailure) {
  if (failure.kind === "aborted") return;
  console.error(
    `[TORQ AI] ${context}: ${failure.kind}${failure.status ? ` (HTTP ${failure.status}${failure.code ? `, ${failure.code}` : ""})` : ""} — ${adminHints[failure.kind]} Detalhe: ${failure.message}`,
  );
}
