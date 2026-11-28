import "server-only";
import { headers } from "next/headers";

/**
 * Proteção contra robôs (Cloudflare Turnstile). Só funciona quando TURNSTILE_SECRET_KEY e
 * NEXT_PUBLIC_TURNSTILE_SITE_KEY estão configuradas; sem elas, os formulários seguem como antes.
 */
export const turnstileEnabled = () => Boolean(process.env.TURNSTILE_SECRET_KEY && process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);

export async function verifyTurnstile(fd: FormData): Promise<boolean> {
  if (!turnstileEnabled()) return true;
  const token = String(fd.get("cf-turnstile-response") ?? "");
  if (!token) return false;
  try {
    const h = await headers();
    const ip = h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
    const body = new URLSearchParams({ secret: process.env.TURNSTILE_SECRET_KEY as string, response: token, ...(ip ? { remoteip: ip } : {}) });
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body, cache: "no-store", signal: AbortSignal.timeout(8000) });
    const j = (await r.json()) as { success?: boolean };
    return Boolean(j.success);
  } catch (e) {
    // Se a Cloudflare estiver fora do ar, não trava o cadastro de clientes reais.
    console.error("[TORQ AI] turnstile:", e instanceof Error ? e.message : e);
    return true;
  }
}
