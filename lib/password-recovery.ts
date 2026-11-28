import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Marca de "chegou pelo link de recuperação de senha".
 *
 * Quem abre o link enviado por e-mail não sabe a senha atual; quem já está logado e quer
 * trocar a senha precisa informá-la (assim um celular esquecido com a sessão aberta não
 * permite tomar a conta). A marca é um cookie assinado, válido por 15 minutos, ligado ao
 * usuário que abriu o link.
 */
export const RECOVERY_COOKIE = "torq_pw_recovery";
export const RECOVERY_TTL_SECONDS = 15 * 60;

function secret() {
  return process.env.CRON_SECRET || process.env.SUPABASE_SECRET_KEY || process.env.NEXT_PUBLIC_SUPABASE_URL || "torq-ai";
}

const sign = (payload: string) => createHmac("sha256", secret()).update(payload).digest("base64url");

export function recoveryToken(userId: string, now = Date.now()) {
  const exp = Math.floor(now / 1000) + RECOVERY_TTL_SECONDS;
  const payload = `${userId}.${exp}`;
  return `${payload}.${sign(payload)}`;
}

export function isValidRecoveryToken(token: string | undefined, userId: string, now = Date.now()) {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [uid, exp, mac] = parts;
  if (uid !== userId || !/^\d+$/.test(exp) || Number(exp) * 1000 < now) return false;
  const expected = Buffer.from(sign(`${uid}.${exp}`));
  const got = Buffer.from(mac);
  return expected.length === got.length && timingSafeEqual(expected, got);
}
