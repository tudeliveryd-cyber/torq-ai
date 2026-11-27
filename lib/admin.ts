import "server-only";
import { notFound } from "next/navigation";
import { createClient, requireUser } from "@/lib/supabase/server";

/** Exige administrador. Para quem não é, a área simplesmente não existe (404). */
export async function requireAdmin() {
  const user = await requireUser("/admin");
  const supabase = await createClient();
  const { data } = await supabase.rpc("is_admin");
  if (data !== true) notFound();
  return { user, supabase };
}

/** Preços de referência para estimar o custo da IA (US$). Ajustáveis por variável de ambiente. */
export function aiPrices() {
  const n = (v: string | undefined, d: number) => (v && !Number.isNaN(Number(v)) ? Number(v) : d);
  return {
    inputPerMTok: n(process.env.AI_PRICE_INPUT_PER_MTOK, 2),
    outputPerMTok: n(process.env.AI_PRICE_OUTPUT_PER_MTOK, 10),
    transcribePerMinute: n(process.env.AI_PRICE_TRANSCRIBE_PER_MIN, 0.0045),
  };
}

export const money = (value: number, currency = "USD") =>
  new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency,
    minimumFractionDigits: currency === "PYG" ? 0 : 2,
    maximumFractionDigits: currency === "PYG" ? 0 : 2,
  }).format(value);

export const num = (value: number) => new Intl.NumberFormat("pt-BR").format(value);

export const dateTime = (value: string | null | undefined) =>
  value
    ? new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Asuncion" }).format(new Date(value))
    : "—";

export const date = (value: string | null | undefined) =>
  value ? new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "UTC" }).format(new Date(value)) : "—";

export const subscriptionStatusLabel: Record<string, string> = {
  pending: "Aguardando pagamento",
  active: "Ativa",
  past_due: "Em atraso",
  canceled: "Cancelada",
  expired: "Vencida",
};
export const paymentStatusLabel: Record<string, string> = {
  pending: "Pendente",
  paid: "Pago",
  failed: "Falhou",
  refunded: "Reembolsado",
  canceled: "Cancelado",
};
export const methodLabel: Record<string, string> = {
  transfer: "Transferência",
  qr: "QR",
  cash: "Dinheiro",
  card: "Cartão",
  pix: "Pix",
  courtesy: "Cortesia",
  provider: "Provedor online",
};
