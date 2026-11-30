import { z } from "zod";

export const emailSchema = z.string().trim().toLowerCase().email();
export const passwordSchema = z.string().min(8).max(72);

/** Aceita somente caminhos internos para evitar redirecionamento para outro site. */
export function safeNext(value: unknown, fallback = "/painel") {
  if (typeof value !== "string") return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  return value;
}

export type AuthErrorKey =
  | "invalidCredentials"
  | "emailNotConfirmed"
  | "userExists"
  | "weakPassword"
  | "passwordMismatch"
  | "wrongCurrentPassword"
  | "invalidEmail"
  | "nameRequired"
  | "rateLimit"
  | "linkInvalid"
  | "captcha"
  | "specialtiesRequired"
  | "usernameNoReset"
  | "generic";

/** Converte erros do Supabase Auth em chaves de tradução. */
export function mapAuthError(error: { code?: string; message?: string; status?: number } | null): AuthErrorKey {
  const code = error?.code ?? "";
  switch (code) {
    case "invalid_credentials":
      return "invalidCredentials";
    case "email_not_confirmed":
      return "emailNotConfirmed";
    case "user_already_exists":
    case "email_exists":
      return "userExists";
    case "weak_password":
      return "weakPassword";
    case "email_address_invalid":
    case "validation_failed":
      return "invalidEmail";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "rateLimit";
    case "otp_expired":
    case "flow_state_expired":
    case "bad_code_verifier":
      return "linkInvalid";
  }
  if (error?.status === 429) return "rateLimit";
  return "generic";
}
