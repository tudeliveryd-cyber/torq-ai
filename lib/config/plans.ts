/**
 * Planos comerciais. Preços e limites vêm da tabela `plans` do banco (editáveis no
 * painel administrativo). Este arquivo só define a ordem e o plano em destaque.
 */
export type PlanId = "free" | "plus" | "pro" | "business";
/** "free" = conta sem plano ativo (aguardando pagamento); não aparece para venda. */
export const PLAN_ORDER: PlanId[] = ["free", "plus", "pro", "business"];
export const FEATURED_PLAN: PlanId = "pro";

export function formatMoney(value: number, currency: string, locale: "pt" | "es") {
  // Guarani sempre no formato paraguaio ("Gs. 320.000"), mesmo com o sistema em português
  return new Intl.NumberFormat(currency === "PYG" || locale === "es" ? "es-PY" : "pt-BR", {
    style: "currency",
    currency,
    minimumFractionDigits: currency === "PYG" ? 0 : 2,
    maximumFractionDigits: currency === "PYG" ? 0 : 2,
  }).format(value);
}

export function formatUsd(value: number, locale: "pt" | "es") {
  return new Intl.NumberFormat(locale === "pt" ? "pt-BR" : "es-PY", {
    minimumFractionDigits: value % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(value);
}
