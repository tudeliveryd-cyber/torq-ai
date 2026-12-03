/* Propostas Inteligentes (Painel Araújo Tech): tipos e cálculos usados no Painel, no link do cliente e no PDF.
   Regra de ouro: custos internos, margem e horas nunca entram no que o cliente vê (ProposalSnapshot). */

export type Currency = "PYG" | "USD" | "BRL";
export const CURRENCIES: Currency[] = ["PYG", "USD", "BRL"];
export const CURRENCY_LABEL: Record<Currency, string> = { PYG: "Guaranís (Gs.)", USD: "Dólares (US$)", BRL: "Reais (R$)" };

export function fmtMoney(n: number, cur: Currency = "PYG") {
  const v = Math.round(Number(n) || 0);
  if (cur === "USD") return `US$ ${v.toLocaleString("en-US")}`;
  if (cur === "BRL") return `R$ ${v.toLocaleString("pt-BR")}`;
  return `Gs. ${v.toLocaleString("es-PY")}`;
}
/** Arredonda para um valor "redondo" na moeda (Gs. de 10 mil em 10 mil; US$/R$ de 10 em 10). */
export const roundMoney = (n: number, cur: Currency = "PYG") => {
  const step = cur === "PYG" ? 10000 : 10;
  return Math.round((Number(n) || 0) / step) * step;
};

/** Lista segura vinda do banco (jsonb pode vir nulo ou como objeto vazio). */
export const asList = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

export interface QuoteItem { title: string; description: string; amount: number; hours?: number; manual?: boolean }
export interface ExtraItem { title: string; description: string; amount: number; monthly?: boolean }
export interface ModuleInfo { name: string; description: string; features?: string[] }

/** Valor da hora de venda: custo da hora com a margem desejada (margem sobre o preço). */
export function saleHourRate(costHour: number, marginPct: number, cur: Currency = "PYG") {
  const m = Math.min(Math.max(Number(marginPct) || 0, 0), 94) / 100;
  const raw = (Number(costHour) || 0) / (1 - m);
  return cur === "PYG" ? Math.round(raw / 1000) * 1000 : Math.round(raw);
}

export interface Totals { subtotal: number; discount: number; total: number; monthly: number; itemsTotal: number; extrasOnce: number }
export function computeTotals(items: Pick<QuoteItem, "amount">[], extras: ExtraItem[], discountType: string | null | undefined, discountValue: number | null | undefined): Totals {
  const itemsTotal = items.reduce((t, i) => t + (Number(i.amount) || 0), 0);
  const extrasOnce = extras.filter((e) => !e.monthly).reduce((t, e) => t + (Number(e.amount) || 0), 0);
  const monthly = extras.filter((e) => e.monthly).reduce((t, e) => t + (Number(e.amount) || 0), 0);
  const subtotal = itemsTotal + extrasOnce;
  const dv = Math.max(0, Number(discountValue) || 0);
  const discount = discountType === "pct" ? Math.round((subtotal * Math.min(dv, 100)) / 100) : discountType === "amount" ? Math.min(dv, subtotal) : 0;
  return { subtotal, discount, total: Math.max(0, subtotal - discount), monthly, itemsTotal, extrasOnce };
}

/** Custos internos e margem real (só a equipe vê). */
export function internalCosts(items: Pick<QuoteItem, "hours">[], costHour: number, otherCosts: number, total: number) {
  const hours = items.reduce((t, i) => t + (Number(i.hours) || 0), 0);
  const cost = Math.round(hours * (Number(costHour) || 0) + (Number(otherCosts) || 0));
  const profit = total - cost;
  return { hours: Math.round(hours * 10) / 10, cost, profit, marginPct: total > 0 ? Math.round((profit / total) * 1000) / 10 : 0 };
}

/** O que o cliente vê. Congelado em cada versão enviada. */
export interface ProposalSnapshot {
  no?: number | null;
  version: number;
  created_at: string;
  business_name: string;
  contact_name?: string | null;
  project_name?: string | null;
  intro?: string | null;
  description?: string | null;
  tech_spec?: string | null;
  technologies?: string | null;
  modules?: ModuleInfo[];
  items: { title: string; description: string; amount: number }[];
  extras?: ExtraItem[];
  subtotal: number;
  discount?: { type: string; value: number; amount: number } | null;
  total: number;
  monthly_total?: number;
  days?: number | null;
  payment_terms?: string | null;
  includes?: string | null;
  excludes?: string | null;
  notes?: string | null;
  valid_until?: string | null;
  currency?: Currency;
  photos?: string[];
  /** Logo do cliente (caminho no armazenamento), mostrado no link e no PDF. */
  client_logo?: string | null;
  /** Textos do cliente em espanhol e português (traduzidos ao enviar). */
  i18n?: Partial<Record<PLang, ProposalText>>;
}

export type PLang = "es" | "pt";
/** Só os textos que o cliente lê (sem valores). */
export interface ProposalText {
  project_name?: string | null;
  intro?: string | null;
  tech_spec?: string | null;
  technologies?: string | null;
  modules?: ModuleInfo[];
  items?: { title: string; description: string }[];
  extras?: { title: string; description: string }[];
  payment_terms?: string | null;
  includes?: string | null;
  excludes?: string | null;
  notes?: string | null;
}

export function proposalText(p: ProposalSnapshot): ProposalText {
  return {
    project_name: p.project_name ?? null, intro: p.intro || p.description || null, tech_spec: p.tech_spec ?? null, technologies: p.technologies ?? null,
    modules: (p.modules ?? []).map((m) => ({ name: m.name, description: m.description, features: m.features ?? [] })),
    items: p.items.map((i) => ({ title: i.title, description: i.description })),
    extras: (p.extras ?? []).map((e) => ({ title: e.title, description: e.description })),
    payment_terms: p.payment_terms ?? null, includes: p.includes ?? null, excludes: p.excludes ?? null, notes: p.notes ?? null,
  };
}

/** A proposta no idioma pedido. Valores e quantidades nunca mudam: só os textos. Sem tradução, fica o original. */
export function localize(p: ProposalSnapshot, lang: PLang): ProposalSnapshot {
  const t = p.i18n?.[lang];
  if (!t) return p;
  const str = (a: string | null | undefined, b: string | null | undefined) => (b && b.trim() ? b : a ?? null);
  const sameLen = <T,>(orig: T[] | undefined, tr: T[] | undefined) => !!tr && !!orig && tr.length === orig.length;
  const mods = p.modules ?? [];
  const extras = p.extras ?? [];
  return {
    ...p,
    project_name: str(p.project_name, t.project_name),
    intro: str(p.intro || p.description, t.intro),
    tech_spec: str(p.tech_spec, t.tech_spec),
    technologies: str(p.technologies, t.technologies),
    modules: sameLen(mods, t.modules) ? mods.map((m, i) => ({ name: str(m.name, t.modules![i].name) ?? m.name, description: str(m.description, t.modules![i].description) ?? "", features: (t.modules![i].features?.length ? t.modules![i].features : m.features) ?? [] })) : mods,
    items: sameLen(p.items, t.items) ? p.items.map((it, i) => ({ ...it, title: str(it.title, t.items![i].title) ?? it.title, description: str(it.description, t.items![i].description) ?? "" })) : p.items,
    extras: sameLen(extras, t.extras) ? extras.map((e, i) => ({ ...e, title: str(e.title, t.extras![i].title) ?? e.title, description: str(e.description, t.extras![i].description) ?? "" })) : extras,
    payment_terms: str(p.payment_terms, t.payment_terms),
    includes: str(p.includes, t.includes),
    excludes: str(p.excludes, t.excludes),
    notes: str(p.notes, t.notes),
  };
}

/** Monta o conteúdo que o cliente vê a partir do rascunho (sem custos internos nem horas). */
export function buildSnapshot(r: Record<string, unknown>, version: number, photos: string[], validUntil: string): ProposalSnapshot {
  const items = asList<QuoteItem>(r.quote_items).map((i) => ({ title: i.title, description: i.description, amount: Number(i.amount) || 0 }));
  const extras = asList<ExtraItem>(r.extras).map((e) => ({ title: e.title, description: e.description, amount: Number(e.amount) || 0, ...(e.monthly ? { monthly: true } : {}) }));
  const base = items.length ? items : r.quote_amount ? [{ title: "Desarrollo del sistema", description: "", amount: Number(r.quote_amount) }] : [];
  const t = computeTotals(base, extras, r.discount_type as string | null, r.discount_value as number | null);
  const modules = asList<ModuleInfo>(r.modules).map((m) => ({ name: m.name, description: m.description, features: asList<string>(m.features) }));
  return {
    no: (r.proposal_no as number | null) ?? null, version, created_at: new Date().toISOString(),
    business_name: String(r.business_name), contact_name: (r.contact_name as string | null) ?? null,
    project_name: (r.project_name as string | null) ?? null, intro: (r.intro as string | null) ?? null, description: (r.description as string | null) ?? null,
    tech_spec: (r.tech_spec as string | null) ?? null, technologies: (r.technologies as string | null) ?? null, modules,
    items: base, extras, subtotal: t.subtotal,
    discount: t.discount ? { type: String(r.discount_type), value: Number(r.discount_value) || 0, amount: t.discount } : null,
    total: t.total, monthly_total: t.monthly, days: (r.quote_days as number | null) ?? null,
    payment_terms: (r.payment_terms as string | null) ?? null, includes: (r.includes as string | null) ?? null, excludes: (r.excludes as string | null) ?? null,
    notes: (r.quote_notes as string | null) ?? null, valid_until: validUntil, currency: (r.currency as Currency) ?? "PYG", photos,
  };
}

export const proposalCode = (no: number | null | undefined, created?: string | null) =>
  no ? `AT-${(created ?? new Date().toISOString()).slice(0, 4)}-${String(no).padStart(4, "0")}` : "—";

/** Status que a equipe pode escolher à mão (os outros vêm do fluxo: envio, cliente, conversão). */
export const MANUAL_STATUS = ["draft", "review", "negotiating"] as const;

export const EVENT_LABEL: Record<string, string> = {
  created: "Proposta criada", file: "Arquivo anexado", ai: "Análise com IA", saved: "Proposta editada", sent: "Versão enviada ao cliente",
  link: "Novo link gerado", viewed: "Cliente abriu o link", approved: "Cliente aprovou", rejected: "Cliente recusou", changes: "Cliente pediu alterações",
  converted: "Convertida em projeto", followup: "Retorno agendado", status: "Status alterado", expired: "Proposta expirou",
};
