/**
 * Contato oficial do suporte. A variável de ambiente da Vercel tem prioridade;
 * sem ela, usa o WhatsApp oficial informado pelo responsável (0982 086 171, Paraguai).
 */
export const SUPPORT_WHATSAPP_DEFAULT = "595982086171";

export function supportWhatsapp(): string {
  return (process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP || SUPPORT_WHATSAPP_DEFAULT).replace(/\D/g, "");
}

/** E-mail oficial do suporte (Cloudflare Email Routing → Gmail do responsável). */
export const SUPPORT_EMAIL_DEFAULT = "soporte@torqaiassist.com";

export function supportEmail(): string {
  return process.env.NEXT_PUBLIC_SUPPORT_EMAIL || SUPPORT_EMAIL_DEFAULT;
}

/** Horário de atendimento do suporte (hora do Paraguai). */
export function supportHours(locale: string): string {
  return locale === "es"
    ? "Lunes a viernes 8:00–18:00, sábados 8:00–12:00"
    : "Segunda a sexta 8:00–18:00, sábados 8:00–12:00";
}
