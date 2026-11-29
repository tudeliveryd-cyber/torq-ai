/**
 * Contato oficial do suporte. A variável de ambiente da Vercel tem prioridade;
 * sem ela, usa o WhatsApp oficial informado pelo responsável (0982 086 171, Paraguai).
 */
export const SUPPORT_WHATSAPP_DEFAULT = "595982086171";

export function supportWhatsapp(): string {
  return (process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP || SUPPORT_WHATSAPP_DEFAULT).replace(/\D/g, "");
}
