import "server-only";
import { adminClient } from "@/lib/supabase/admin";
import { publicOrigin } from "@/lib/origin";

/**
 * Link para o cliente criar a própria senha (contas criadas pelo administrador).
 * Leva a /acesso, uma página com um botão: o link de verificação só é usado quando a pessoa toca,
 * então a prévia do WhatsApp não gasta o link.
 */
export async function accessLink(email: string, locale: "pt" | "es"): Promise<string | null> {
  const admin = adminClient();
  if (!admin) return null;
  const { data, error } = await admin.auth.admin.generateLink({ type: "recovery", email });
  const hashed = data?.properties?.hashed_token;
  if (error || !hashed) return null;
  return `${await publicOrigin()}/acesso?t=${encodeURIComponent(hashed)}&l=${locale}`;
}

/** Mensagem pronta para o WhatsApp, no idioma do cliente. */
export function accessMessage(name: string, email: string, link: string, locale: "pt" | "es") {
  const first = name.trim().split(/\s+/)[0] ?? "";
  return locale === "es"
    ? `Hola${first ? ` ${first}` : ""}, su acceso a TORQ AI está listo.\n\nCree su contraseña en este enlace:\n${link}\n\nSu usuario es: ${email}\n\nSi el enlace venció, ingrese a torqaiassist.com, toque "Olvidé mi contraseña" y use este correo.`
    : `Olá${first ? ` ${first}` : ""}, seu acesso ao TORQ AI está pronto.\n\nCrie sua senha neste link:\n${link}\n\nSeu usuário é: ${email}\n\nSe o link vencer, entre em torqaiassist.com, toque em "Esqueci minha senha" e use este e-mail.`;
}
