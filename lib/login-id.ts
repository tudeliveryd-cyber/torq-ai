import { z } from "zod";

/**
 * Contas sem e-mail (criadas pelo administrador com usuário e senha).
 * Por dentro o login continua sendo um e-mail, num endereço interno que nunca recebe mensagens.
 */
export const USERNAME_DOMAIN = "usuarios.torqaiassist.com";

/** Usuário: 3 a 30 letras minúsculas, números, ponto, hífen ou sublinhado (sem acentos nem espaços). */
export const usernameSchema = z
  .string()
  .trim()
  .transform((v) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, ""))
  .pipe(z.string().regex(/^[a-z0-9][a-z0-9._-]{2,29}$/));

export const usernameEmail = (username: string) => `${username}@${USERNAME_DOMAIN}`;
export const isUsernameEmail = (email?: string | null) => !!email && email.toLowerCase().endsWith(`@${USERNAME_DOMAIN}`);

/** Como mostrar o login da conta: o e-mail, ou só o usuário quando a conta não tem e-mail. */
export const displayLogin = (email?: string | null) => (isUsernameEmail(email) ? email!.split("@")[0] : (email ?? ""));

/** O que a pessoa digitou na tela de entrar (e-mail ou usuário) convertido no login interno; null se inválido. */
export function loginFromInput(raw: unknown): string | null {
  const v = String(raw ?? "").trim();
  if (v.includes("@")) {
    const e = z.string().trim().toLowerCase().email().safeParse(v);
    return e.success ? e.data : null;
  }
  const u = usernameSchema.safeParse(v);
  return u.success ? usernameEmail(u.data) : null;
}
