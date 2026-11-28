import type { AccountType, Plan } from "@/lib/supabase/types";

/**
 * Planos comerciais. Preços e limites vêm da tabela `plans` do banco (editáveis no
 * painel administrativo). Este arquivo só define a ordem e o plano em destaque.
 */
export type PlanId = "free" | "plus" | "pro" | "business" | "heavy";
/** "free" = conta sem plano ativo (aguardando pagamento); não aparece para venda. */
export const PLAN_ORDER: PlanId[] = ["free", "plus", "pro", "business", "heavy"];
/** Planos vendidos (ids aceitos nos pedidos e no cadastro). */
export const PAID_PLANS = ["plus", "pro", "business", "heavy"] as const;
export const FEATURED_PLAN: PlanId = "pro";
/** Plano em destaque para cada tipo de conta. */
export const FEATURED_BY_TYPE: Record<AccountType, PlanId> = { mechanic: "pro", workshop: "business" };

/** O plano pode ser contratado por este tipo de conta? (sem a informação no banco, vale para todos) */
export function planAllows(plan: Pick<Plan, "account_types">, type: AccountType) {
  return !plan.account_types?.length || plan.account_types.includes(type);
}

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

/** Valor em Guaranis, arredondado para o milhar mais próximo (somente exibição). */
export function toPyg(usd: number, rate: number) {
  return Math.round((usd * rate) / 1000) * 1000;
}

/** "Gs. 291.000" */
export function formatPyg(usd: number, rate: number) {
  return `Gs. ${new Intl.NumberFormat("es-PY", { maximumFractionDigits: 0 }).format(toPyg(usd, rate))}`;
}

/** Valor para textos: "Gs. 291.000 (US$ 39,90)" com cotação; "US$ 39,90" sem cotação. */
export function formatPrice(usd: number, locale: "pt" | "es", rate?: number | null) {
  const us = `US$ ${formatUsd(usd, locale)}`;
  return rate ? `${formatPyg(usd, rate)} (${us})` : us;
}
