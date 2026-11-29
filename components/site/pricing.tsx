"use client";

import { useState } from "react";
import clsx from "clsx";
import { BadgeCheck, Bike, Car, Check, ChevronDown, Gift, Minus, Tractor, Truck } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import type React from "react";
import { FEATURED_BY_TYPE, FEATURED_PLAN, formatPyg, formatUsd, planAllows, priceFor, type BillingInterval } from "@/lib/config/plans";
import { planSpecialties } from "@/lib/specialties";
import { fmt } from "@/lib/i18n/format";
import type { Dictionary } from "@/lib/i18n/dictionaries/pt";
import type { AccountType, Plan, Segment } from "@/lib/supabase/types";

type Pyg = { rate: number; updatedAt: string | null } | null | undefined;

/**
 * Recursos listados no cartão do plano. A equipe só vale para contas do tipo Oficina: numa conta
 * Mecânico aparece "1 pessoa"; no site (tipo ainda não escolhido) aparece o limite do plano.
 */
export function planFeatures(plan: Plan, f: Dictionary["pricing"]["features"], accountType?: AccountType) {
  const perDiagnosis = plan.quota_unit === "diagnosis";
  const team = accountType === "mechanic" || plan.max_team_members <= 1 ? f.teamOne : fmt(f.teamMany, { n: plan.max_team_members });
  return [
    plan.monthly_queries === null ? f.unlimitedQueries : fmt(perDiagnosis ? f.diagnoses : f.queries, { n: plan.monthly_queries }),
    ...(perDiagnosis ? [f.followup] : []),
    team,
    plan.max_vehicles === null ? f.unlimitedVehicles : fmt(f.vehicles, { n: plan.max_vehicles }),
    f.history,
    ...(plan.allow_media ? [f.media] : []),
    ...(plan.allow_reports ? [f.reports] : []),
    ...(plan.allow_workshop && accountType !== "mechanic" ? [f.workshop] : []),
  ];
}

const SPECIALTIES = [
  { key: "motos", Icon: Bike },
  { key: "carros", Icon: Car },
  { key: "caminhoes", Icon: Truck },
  { key: "maquinas", Icon: Tractor },
] as const;

/** O plano libera esta especialidade? (planos antigos: leves; HEAVY: as quatro) */
export const planCovers = (p: Plan, key: string) => (planSpecialties(p) as string[]).includes(key);

const usd = (v: number, locale: "pt" | "es") => `US$ ${formatUsd(Math.round(v * 100) / 100, locale)}`;

export function Pricing({
  t,
  plans,
  locale,
  basePath,
  accountType,
  pyg,
  tone = "light",
  segmented = false,
}: {
  t: Dictionary["pricing"];
  plans: Plan[];
  locale: "pt" | "es";
  /** Ex.: "/cadastro" ou "/conta/assinatura" (recebe ?plano=...&periodo=...) */
  basePath: string;
  /** Conta logada: mostra só os planos que o tipo de conta pode contratar. */
  accountType?: AccountType;
  /** Mantido por compatibilidade: os planos novos não dependem do segmento. */
  segment?: Segment;
  /** Cotação do dólar em Guaranis (admin). O preço oficial é em US$; o valor em Gs. aparece embaixo. */
  pyg?: Pyg;
  /** Fundo da seção: "dark" ajusta as notas para texto claro (site com a identidade v2). */
  tone?: "light" | "dark";
  /** Site: escolha do tipo de oficina (motos, autos…) mostra só os planos daquele tipo. */
  segmented?: boolean;
}) {
  const muted = tone === "dark" ? "text-white/60" : "text-graphite-500";
  const [interval, setInterval] = useState<BillingInterval>("month");
  // Só os planos da vitrine (os antigos seguem valendo para quem já assina, mas não são vendidos)
  const visible = plans.filter((p) => p.id !== "free" && p.price_monthly_usd > 0 && p.public_listed !== false && (!accountType || planAllows(p, accountType)));
  const hasSemester = visible.some((p) => p.price_semiannual_usd);
  const [seg, setSeg] = useState<"all" | (typeof SPECIALTIES)[number]["key"]>("motos");
  const shown = segmented && seg !== "all" ? visible.filter((p) => planCovers(p, seg)) : visible;
  // Plano em destaque: o da especialidade escolhida (só ela), senão o padrão
  const segPlan = segmented && seg !== "all" ? shown.find((p) => (planSpecialties(p) as string[]).length === 1) : undefined;
  const featuredId = segPlan?.id ?? (accountType ? FEATURED_BY_TYPE[accountType] : FEATURED_PLAN);
  const name = (p: Plan) => (locale === "es" ? p.name.replace("CAMINHÕES", "CAMIONES") : p.name);
  const periodParam = { month: "mensal", semester: "semestral", year: "anual" } as const;
  const hrefFor = (p: Plan) => `${basePath}?plano=${p.id}&periodo=${periodParam[interval]}`;
  const perLabel = { month: t.perMonth, semester: t.perSemester, year: t.perYear } as const;
  const options: { key: BillingInterval; label: string }[] = [
    { key: "month", label: t.optMonthly },
    ...(hasSemester ? [{ key: "semester" as const, label: t.optSemiannual }] : []),
    { key: "year", label: t.optYearly },
  ];

  return (
    <div>
      {/* Sem custo de instalação */}
      <div className="mx-auto max-w-4xl rounded-xl border border-mist-200 bg-white p-5 text-graphite sm:p-6" data-testid="no-setup">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-md">
            <p className="flex items-center gap-2 font-display text-base font-bold">
              <BadgeCheck className="h-5 w-5 text-brand" strokeWidth={1.75} aria-hidden="true" />
              {t.noSetupTitle}
            </p>
            <p className="mt-1 text-sm leading-relaxed text-graphite-600">{t.noSetupText}</p>
          </div>
          <ul className="grid gap-1.5 text-sm">
            {t.noSetupItems.map((item) => (
              <li key={item} className="flex items-center gap-2">
                <Check className="h-4 w-4 shrink-0 text-brand" strokeWidth={2} aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Destaque do anual */}
      <div className="mt-6 flex justify-center">
        <p className="inline-flex items-center gap-2 rounded-full bg-accent px-4 py-2 text-center text-[13px] font-bold tracking-wide text-graphite" data-testid="promo-annual">
          <Gift className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
          {t.promo}
        </p>
      </div>

      {/* Modalidade */}
      <div className="mt-4 flex justify-center">
        <div className="inline-flex rounded-lg border border-mist-200 bg-white p-1" role="group" aria-label={options.map((o) => o.label).join(" / ")}>
          {options.map((o) => (
            <button
              key={o.key}
              type="button"
              onClick={() => setInterval(o.key)}
              aria-pressed={interval === o.key}
              data-testid={`interval-${o.key}`}
              className={clsx(
                "rounded-md px-3 py-2 text-sm font-medium transition-colors sm:px-4",
                interval === o.key ? "bg-graphite text-white" : "text-graphite-600 hover:text-graphite",
              )}
            >
              {o.label}
              {o.key === "year" && <span className={clsx("ml-1.5 text-xs", interval === o.key ? "text-accent" : "text-brand")}>{t.yearFree}</span>}
            </button>
          ))}
        </div>
      </div>
      {interval === "year" && <p className={clsx("mt-2 text-center text-xs", muted)}>{t.promoNote}</p>}

      {segmented && (
        <div className="mt-8 text-center" data-testid="plan-segments">
          <p className={clsx("text-sm font-medium", tone === "dark" ? "text-white/80" : "text-graphite-600")}>{t.segmentsLabel}</p>
          <div className="mt-3 inline-flex flex-wrap justify-center gap-2" role="group" aria-label={t.segmentsLabel}>
            {[...SPECIALTIES.map(({ key, Icon }) => ({ key, Icon, label: t.specialtyNames[key] })), { key: "all" as const, Icon: null, label: t.segmentAll }].map(({ key, Icon, label }) => (
              <button
                key={key}
                type="button"
                onClick={() => setSeg(key)}
                aria-pressed={seg === key}
                data-testid={`segment-${key}`}
                className={clsx(
                  "inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors",
                  seg === key
                    ? "border-accent bg-accent text-graphite"
                    : tone === "dark"
                      ? "border-white/20 bg-white/[0.04] text-white hover:border-white/50"
                      : "border-mist-200 bg-white text-graphite hover:border-graphite-500",
                )}
              >
                {Icon && <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />}
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className={clsx("mx-auto mt-10 grid gap-5 sm:grid-cols-2", shown.length <= 3 ? "max-w-5xl lg:grid-cols-3" : "max-w-6xl xl:grid-cols-4")}>
        {shown.map((p) => {
          const featured = p.id === featuredId;
          const price = priceFor(p, interval) ?? p.price_monthly_usd;
          const monthly = p.price_monthly_usd;
          const semester = p.price_semiannual_usd ?? null;
          const year = p.price_yearly_usd;
          return (
            <article
              key={p.id}
              data-testid={`plan-card-${p.id}`}
              className={clsx(
                "relative flex flex-col rounded-xl border bg-white p-6 text-graphite",
                featured ? (tone === "dark" ? "border-accent shadow-[0_0_0_1px_#FFC21A,0_24px_60px_rgba(138,18,214,.35)]" : "border-brand shadow-card ring-1 ring-brand") : "border-mist-200",
              )}
            >
              {featured && shown.length > 1 && (
                <span className={clsx("eyebrow absolute -top-3 left-6 rounded px-2 py-1 text-[11px]", tone === "dark" ? "bg-accent text-graphite" : "bg-brand text-white")}>{t.popular}</span>
              )}
              <h3 className="font-display text-lg font-bold tracking-wide">{name(p)}</h3>
              <p className="mt-1 min-h-[40px] text-sm text-graphite-600">{t.descriptions[p.id] ?? p.description}</p>

              <ul className="mt-4 flex flex-wrap gap-1.5" data-testid="plan-covers" aria-label={t.covers}>
                {SPECIALTIES.filter(({ key }) => planCovers(p, key)).map(({ key, Icon }) => (
                  <li key={key} className="inline-flex items-center gap-1.5 rounded-md bg-brand-soft/70 px-2 py-1 text-[12px] font-medium text-graphite">
                    <Icon className="h-3.5 w-3.5 shrink-0 text-brand" strokeWidth={1.75} aria-hidden="true" />
                    {t.specialtyNames[key]}
                  </li>
                ))}
              </ul>

              <div className="mt-5" data-testid="plan-price">
                <p className="flex flex-wrap items-baseline gap-x-1">
                  <span className="text-sm font-medium text-graphite-600">US$</span>
                  <span className="h-display whitespace-nowrap text-4xl leading-tight">{formatUsd(price, locale)}</span>
                  <span className="text-sm text-graphite-500">{perLabel[interval]}</span>
                </p>
                {pyg && (
                  <p className="mt-0.5 text-sm text-graphite-600" data-testid="plan-pyg">
                    {fmt(t.pygApprox, { v: formatPyg(price, pyg.rate) })}
                  </p>
                )}
              </div>
              <p className="mt-2 inline-flex w-fit items-center rounded-md bg-accent/15 px-2 py-1 text-xs font-medium text-graphite" data-testid="plan-per-day">
                {fmt(t.perDayRef, { v: `US$ ${new Intl.NumberFormat(locale === "pt" ? "pt-BR" : "es-PY", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Math.round((monthly / 30) * 100) / 100)}` })}
              </p>

              {/* As três modalidades */}
              <dl className="mt-4 space-y-1.5 rounded-lg bg-mist/50 p-3 text-[13px]" data-testid="plan-intervals">
                <div className="flex justify-between gap-2">
                  <dt className="text-graphite-600">{t.optMonthly}</dt>
                  <dd className="font-medium">{usd(monthly, locale)}</dd>
                </div>
                {semester ? (
                  <div className="flex justify-between gap-2" data-testid="plan-semester">
                    <dt className="text-graphite-600">{t.optSemiannual}</dt>
                    <dd className="text-right">
                      <span className="font-medium">{usd(semester, locale)}</span>
                      <span className="block text-[11px] text-brand">{fmt(t.semesterSave, { v: usd(monthly * 6 - semester, locale) })}</span>
                    </dd>
                  </div>
                ) : null}
                <div className="flex justify-between gap-2" data-testid="plan-year">
                  <dt className="text-graphite-600">{t.optYearly}</dt>
                  <dd className="text-right">
                    <span className="font-medium">{usd(year, locale)}</span>
                    {year < monthly * 12 && <span className="block text-[11px] font-medium text-brand">{Math.round(year / monthly) === 10 ? t.yearFree : fmt(t.save, { n: Math.round((1 - year / (monthly * 12)) * 100) })}</span>}
                  </dd>
                </div>
              </dl>

              <ul className="mt-5 flex-1 space-y-2.5">
                {planFeatures(p, t.features, accountType).map((f) => (
                  <li key={f} className="flex items-start gap-2.5 text-sm">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand" strokeWidth={2} aria-hidden="true" />
                    {f}
                  </li>
                ))}
              </ul>
              <ButtonLink href={hrefFor(p)} variant={featured ? "primary" : "secondary"} className="mt-6 w-full">
                {t.ctaFree}
              </ButtonLink>
            </article>
          );
        })}
      </div>
      {!accountType && visible.length > 1 && !segmented && <CompareTable t={t} plans={visible} locale={locale} interval={interval} featuredId={featuredId} tone={tone} />}
      {!accountType && visible.length > 1 && segmented && (
        <details className="group mx-auto mt-12 max-w-6xl">
          <summary className={clsx("mx-auto flex min-h-[44px] w-fit cursor-pointer list-none items-center gap-2 rounded-full border px-5 text-sm font-semibold [&::-webkit-details-marker]:hidden", tone === "dark" ? "border-white/25 text-white hover:border-white/60" : "border-mist-200 text-graphite")} data-testid="compare-toggle">
            {t.compareShow}
            <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" strokeWidth={2} aria-hidden="true" />
          </summary>
          <CompareTable t={t} plans={visible} locale={locale} interval={interval} featuredId={FEATURED_PLAN} tone={tone} />
        </details>
      )}
      <p className={clsx("mx-auto mt-6 max-w-3xl text-center text-xs", muted)}>{t.perDayNote}</p>
      <p className={clsx("mx-auto mt-1 max-w-3xl text-center text-xs", muted)}>{t.footnoteUsd}</p>
      {pyg && (
        <p className={clsx("mt-1 text-center text-xs", muted)} data-testid="pyg-rate">
          {fmt(t.rateNote, {
            rate: new Intl.NumberFormat("es-PY").format(pyg.rate),
            date: pyg.updatedAt ? new Intl.DateTimeFormat(locale === "pt" ? "pt-BR" : "es-PY", { timeZone: "America/Asuncion" }).format(new Date(pyg.updatedAt)) : "-",
          })}
        </p>
      )}
    </div>
  );
}

function CompareTable({
  t,
  plans,
  locale,
  interval,
  featuredId,
  tone,
}: {
  tone: "light" | "dark";
  t: Dictionary["pricing"];
  plans: Plan[];
  locale: "pt" | "es";
  interval: BillingInterval;
  featuredId: string;
}) {
  const c = t.compare;
  const yes = (on: boolean) =>
    on ? <Check className="mx-auto h-5 w-5 text-brand" strokeWidth={2} aria-label={c.yes} /> : <Minus className="mx-auto h-5 w-5 text-mist-300" strokeWidth={2} aria-label={c.no} />;
  const nf = new Intl.NumberFormat(locale === "pt" ? "pt-BR" : "es-PY");
  const priceLabel = interval === "year" ? c.priceYear : interval === "semester" ? c.priceSemester : c.price;
  const rows: { label: string; cell: (p: Plan) => React.ReactNode }[] = [
    { label: priceLabel, cell: (p) => <span className="whitespace-nowrap font-semibold text-graphite">{usd(priceFor(p, interval) ?? p.price_monthly_usd, locale)}</span> },
    ...SPECIALTIES.map(({ key }) => ({ label: t.specialtyNames[key], cell: (p: Plan) => yes(planCovers(p, key)) })),
    { label: c.diagnoses, cell: (p) => (p.monthly_queries === null ? c.unlimited : nf.format(p.monthly_queries)) },
    { label: c.team, cell: (p) => String(p.max_team_members) },
    { label: c.accounts, cell: (p: Plan) => [planAllows(p, "mechanic") && c.mechanic, planAllows(p, "workshop") && c.workshop].filter(Boolean).join(" · ") },
    { label: c.media, cell: (p) => yes(Boolean(p.allow_media)) },
    { label: c.reports, cell: (p) => yes(Boolean(p.allow_reports)) },
    { label: c.workshopArea, cell: (p) => yes(Boolean(p.allow_workshop) && planAllows(p, "workshop")) },
  ];
  return (
    <section className="mx-auto mt-14 max-w-6xl" aria-labelledby="compare-title" data-testid="plan-compare">
      <h3 id="compare-title" className={clsx("text-center font-display text-xl font-semibold", tone === "dark" && "text-white")}>{c.title}</h3>
      <p className={clsx("mt-2 text-center text-xs md:hidden", tone === "dark" ? "text-white/60" : "text-graphite-500")}>{c.hint}</p>
      <div className="mt-6 overflow-x-auto rounded-xl border border-mist-200 bg-white text-graphite">
        <table className="w-full min-w-[760px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-mist-200">
              <th scope="col" className="sticky left-0 z-10 bg-white px-4 py-4 text-left text-xs font-medium text-graphite-500">{c.feature}</th>
              {plans.map((p) => (
                <th key={p.id} scope="col" className={clsx("px-3 py-4 text-center font-display text-[12px] font-bold tracking-wide", p.id === featuredId && "text-brand")}>
                  {(locale === "es" ? p.name.replace("CAMINHÕES", "CAMIONES") : p.name).replace("TORQ ", "")}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className="border-b border-mist-200 last:border-0">
                <th scope="row" className="sticky left-0 z-10 bg-white px-4 py-3 text-left font-medium text-graphite">{r.label}</th>
                {plans.map((p) => (
                  <td key={p.id} className={clsx("px-3 py-3 text-center text-graphite-600", p.id === featuredId && "bg-brand-soft/30")}>
                    {r.cell(p)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
