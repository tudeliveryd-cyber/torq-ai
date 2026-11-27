import "server-only";
import { createClient, getUser } from "@/lib/supabase/server";

type Level = "info" | "warn" | "error";

const SECRET_PATTERNS = [/sk-[A-Za-z0-9_-]{10,}/g, /sb_secret_[A-Za-z0-9_-]+/g, /eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, /Bearer\s+[A-Za-z0-9._-]+/gi];

/** Remove possíveis chaves/tokens antes de registrar. */
export function redact(text: string) {
  return SECRET_PATTERNS.reduce((acc, re) => acc.replace(re, "[removido]"), text);
}

/**
 * Registra um evento técnico: sempre no console do servidor (logs da hospedagem)
 * e, quando há usuário autenticado, na tabela app_events (visível no painel admin).
 * Nunca lança erro: falhas de log não podem derrubar a requisição.
 */
export async function logEvent(level: Level, source: string, message: string, context?: Record<string, unknown>) {
  const msg = redact(message).slice(0, 1000);
  let ctx: Record<string, unknown> | null = null;
  if (context) {
    const raw = redact(JSON.stringify(context));
    try {
      ctx = raw.length <= 4000 ? JSON.parse(raw) : { truncated: raw.slice(0, 4000) };
    } catch {
      ctx = { unparsable: true };
    }
  }
  const line = `[TORQ AI] ${level.toUpperCase()} ${source}: ${msg}`;
  if (level === "error") console.error(line, ctx ?? "");
  else if (level === "warn") console.warn(line, ctx ?? "");
  else console.info(line);
  try {
    const user = await getUser();
    if (!user) return;
    const supabase = await createClient();
    await supabase.from("app_events").insert({ level, source: source.slice(0, 80), message: msg, context: ctx });
  } catch {
    /* ignora */
  }
}
