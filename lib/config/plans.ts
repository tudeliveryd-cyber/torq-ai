import type { AccountType, Plan } from "@/lib/supabase/types";

/**
 * Planos comerciais. Preços e limites vêm da tabela `plans` do banco (editáveis no
 * painel administrativo). Este arquivo só define a ordem e o plano em destaque.
 */
/** Planos da oferta em dólar (migração 17), na ordem da vitrine. */
export const NEW_PLANS = ["motos", "moto_carro", "carros", "caminhoes", "multi", "maquinas", "heavy_plus", "business_total"] as const;
/** Planos antigos: não são mais vendidos, mas seguem válidos para quem já assina. */
export const LEGACY_PLANS = ["plus", "pro", "business", "heavy"] as const;
export type PlanId = "free" | (typeof NEW_PLANS)[number] | (typeof LEGACY_PLANS)[number];
/** "free" = conta sem plano ativo (aguardando pagamento); não aparece para venda. */
export const PLAN_ORDER: PlanId[] = ["free", ...NEW_PLANS, ...LEGACY_PLANS];
/** Ids aceitos nos pedidos e no cadastro (o banco só aceita planos da vitrine ou o plano atual da conta). */
export const PAID_PLANS = [...NEW_PLANS, ...LEGACY_PLANS] as const;
export const FEATURED_PLAN: PlanId = "moto_carro";
/** Plano em destaque para cada tipo de conta. */
export const FEATURED_BY_TYPE: Record<AccountType, PlanId> = { mechanic: "moto_carro", workshop: "moto_carro" };

export const BILLING_INTERVALS = ["month", "semester", "year"] as const;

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

export type BillingInterval = "month" | "semester" | "year";

/** Preço do plano na modalidade (null = modalidade não oferecida para o plano). */
export function priceFor(plan: Pick<Plan, "price_monthly_usd" | "price_yearly_usd" | "price_semiannual_usd">, interval: BillingInterval): number | null {
  if (interval === "year") return plan.price_yearly_usd || null;
  if (interval === "semester") return plan.price_semiannual_usd ?? null;
  return plan.price_monthly_usd;
}
