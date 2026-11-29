"use client";

import { useState } from "react";
import clsx from "clsx";
import { Bike, Car, Check, Minus, Tractor, Truck } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { ButtonLink } from "@/components/ui/button";
import type React from "react";
import { FEATURED_BY_TYPE, FEATURED_PLAN, formatPyg, formatUsd, planAllows } from "@/lib/config/plans";
import { fmt } from "@/lib/i18n/format";
import type { Dictionary } from "@/lib/i18n/dictionaries/pt";
import type { AccountType, Plan, Segment } from "@/lib/supabase/types";

/**
 * Recursos listados no cartão do plano. A área da oficina e a equipe só valem para contas do tipo
 * Oficina: para uma conta Mecânico essas linhas não aparecem; no site público (tipo ainda não
 * escolhido), aparecem com a indicação de que são para contas Oficina.
 */
export function planFeatures(plan: Plan, f: Dictionary["pricing"]["features"], accountType?: AccountType) {
  const forMechanic = accountType === "mechanic";
  const shared = !accountType && (plan.account_types ?? []).includes("mechanic") && (plan.account_types ?? []).includes("workshop");
  const workshop = plan.allow_workshop && !forMechanic;
  return [
    ...(plan.allow_heavy && !forMechanic ? [f.allBusiness] : []),
    plan.monthly_queries === null ? f.unlimitedQueries : fmt(f.queries, { n: plan.monthly_queries }),
    plan.max_vehicles === null ? f.unlimitedVehicles : fmt(f.vehicles, { n: plan.max_vehicles }),
    f.history,
    ...(plan.allow_media ? [f.media] : []),
    ...(plan.allow_reports ? [f.reports] : []),
    ...(workshop ? [shared ? `${f.workshop} ${f.workshopAccounts}` : f.workshop] : []),
    ...(workshop && plan.max_team_members > 1 ? [shared ? `${fmt(f.team, { n: plan.max_team_members })} ${f.workshopAccounts}` : fmt(f.team, { n: plan.max_team_members })] : []),
  ];
}

const SPECIALTIES = [
  { key: "motos", Icon: Bike, heavy: false },
  { key: "carros", Icon: Car, heavy: false },
  { key: "caminhoes", Icon: Truck, heavy: true },
  { key: "maquinas", Icon: Tractor, heavy: true },
] as const;

/** Especialidades que o plano libera (Opção A): todos os planos liberam motos e carros; o HEAVY libera as quatro. */
export const planCovers = (p: Plan, heavy: boolean) => !heavy || Boolean(p.allow_heavy);

export function Pricing({
  t,
  plans,
  locale,
  basePath,
  accountType,
  segment,
  pyg,
  tone = "light",
}: {
  t: Dictionary["pricing"];
  plans: Plan[];
  locale: "pt" | "es";
  /** Ex.: "/cadastro" ou "/conta/assinatura" (recebe ?plano=...&periodo=...) */
  basePath: string;
  /** Conta logada: mostra só os planos do tipo de conta. Sem isso (site), mostra todos com o público de cada um. */
  accountType?: AccountType;
  /** Segmento da conta logada. Sem ele (site), mostra as abas Leves / Pesados. */
  segment?: Segment;
  /** Cotação do dólar em Guaranis (admin). Com ela, o preço em Gs. fica em destaque e o US$ embaixo. */
  pyg?: { rate: number; updatedAt: string | null } | null;
  /** Fundo da seção: "dark" ajusta as notas para texto claro (site com a identidade v2). */
  tone?: "light" | "dark";
}) {
  const muted = tone === "dark" ? "text-white/60" : "text-graphite-500";
  // Custo por dia: arredonda para baixo até a centena de Gs. (ou centavo de US$), com o símbolo "≈"
  const perDay = (usd: number, days: number) =>
    pyg ? `Gs. ${new Intl.NumberFormat("es-PY").format(Math.floor((usd * pyg.rate) / days / 100) * 100)}` : `US$ ${formatUsd(Math.floor((usd / days) * 100) / 100, locale)}`;
  const [tab, setTab] = useState<Segment>("light");
  const seg = segment ?? tab;
  // Site público: todos os planos lado a lado. Conta logada: só os do tipo de conta e segmento.
  const site = !accountType && !segment;
  const visible = plans.filter(
    (p) => p.id !== "free" && p.price_monthly_usd > 0 && (site || (p.segment ?? "light") === seg) && (!accountType || planAllows(p, accountType)),
  );
  const featuredId = !site && seg === "heavy" ? "heavy" : accountType ? FEATURED_BY_TYPE[accountType] : FEATURED_PLAN;
  const audienceOf = (p: Plan) =>
    p.allow_heavy ? "heavy" : planAllows(p, "mechanic") && planAllows(p, "workshop") ? "both" : planAllows(p, "workshop") ? "workshop" : "mechanic";
  const hrefFor = (p: Plan, i: "month" | "year") => {
    const query = `plano=${p.id}&periodo=${i === "year" ? "anual" : "mensal"}`;
    // No cadastro, já sugere o tipo de conta do plano (quando o plano é de um tipo só)
    const aud = audienceOf(p);
    const perfil = !accountType && (aud === "workshop" || aud === "mechanic") ? `&perfil=${aud === "workshop" ? "oficina" : "mecanico"}` : "";
    return `${basePath}?${query}${perfil}`;
  };
  const [interval, setInterval] = useState<"month" | "year">("month");
  const maxSave = Math.max(
    0,
    ...visible.map((p) => Math.round((1 - p.price_yearly_usd / (p.price_monthly_usd * 12)) * 100)),
  );

  return (
    <div>
      {!segment && !site && (
        <div className="mb-4 flex justify-center">
          <div className="inline-flex rounded-lg border border-mist-200 bg-white p-1" role="tablist">
            {(["light", "heavy"] as const).map((sg) => (
              <button
                key={sg}
                type="button"
                role="tab"
                aria-selected={seg === sg}
                onClick={() => setTab(sg)}
                className={clsx("rounded-md px-4 py-2 text-sm font-medium transition-colors", seg === sg ? "bg-brand text-white" : "text-graphite-600 hover:text-graphite")}
              >
                {t.segments[sg]}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="flex justify-center">
        <div className="inline-flex rounded-lg border border-mist-200 bg-white p-1" role="group" aria-label={`${t.monthly} / ${t.yearly}`}>
          {(["month", "year"] as const).map((i) => (
            <button
              key={i}
              type="button"
              onClick={() => setInterval(i)}
              aria-pressed={interval === i}
              className={clsx(
                "rounded-md px-4 py-2 text-sm font-medium transition-colors",
                interval === i ? "bg-graphite text-white" : "text-graphite-600 hover:text-graphite",
              )}
            >
              {i === "month" ? t.monthly : t.yearly}
              {i === "year" && maxSave > 0 && (
                <span className={clsx("ml-2 text-xs", interval === i ? "text-white/70" : "text-brand")}>{fmt(t.save, { n: maxSave })}</span>
              )}
            </button>
          ))}
        </div>
      </div>

      {accountType && <p className="mt-6 text-center text-sm text-graphite-600">{t.notForType}</p>}
      {!site && seg === "heavy" && (
        <div className="mx-auto mt-6 max-w-2xl">
          <div className="flex justify-center rounded-xl bg-graphite px-4 py-5">
            <Logo heavy priority={false} className="h-14 sm:h-16" />
          </div>
          <p className="mt-4 text-center text-sm leading-relaxed text-graphite-600">{t.heavyIntro}</p>
        </div>
      )}
      <div
        className={clsx(
          "mx-auto mt-10 grid gap-5",
          visible.length === 1 ? "max-w-md" : visible.length === 2 ? "max-w-3xl md:grid-cols-2" : visible.length === 3 ? "max-w-5xl md:grid-cols-3" : "max-w-6xl md:grid-cols-2 xl:grid-cols-4",
        )}
      >
        {visible.map((p) => {
          const featured = p.id === featuredId;
          const showBadge = featured && visible.length > 1;
          const price = interval === "year" ? p.price_yearly_usd : p.price_monthly_usd;
          return (
            <article
              key={p.id}
              className={clsx(
                "relative flex flex-col rounded-xl border bg-white p-7 text-graphite",
                featured ? (tone === "dark" ? "border-accent shadow-[0_0_0_1px_#FFC21A,0_24px_60px_rgba(138,18,214,.35)]" : "border-brand shadow-card ring-1 ring-brand") : "border-mist-200",
              )}
            >
              {showBadge && <span className={clsx("eyebrow absolute -top-3 left-7 rounded px-2 py-1 text-[11px]", tone === "dark" ? "bg-accent text-graphite" : "bg-brand text-white")}>{t.popular}</span>}
              <p className={clsx("eyebrow text-[11px] text-brand", visible.length > 3 && "xl:min-h-[2.9em]")}>{t.audience[audienceOf(p)]}</p>
              <h3 className="mt-1 font-display text-lg font-bold tracking-wide">{p.name}</h3>
              <p className="mt-1 min-h-[40px] text-sm text-graphite-600">{t.descriptions[p.id] ?? p.description}</p>
              {pyg ? (
                <div className="mt-6" data-testid="plan-price">
                  <p className="flex flex-wrap items-baseline gap-x-1">
                    <span className={clsx("h-display whitespace-nowrap text-[32px] leading-tight sm:text-4xl", visible.length > 3 && "xl:text-[27px]")}>{formatPyg(price, pyg.rate)}</span>
                    <span className="text-sm text-graphite-500">{interval === "year" ? t.perYear : t.perMonth}</span>
                  </p>
                  <p className="mt-1 text-sm text-graphite-600">
                    US$ {formatUsd(price, locale)}
                    {interval === "year" ? t.perYear : t.perMonth}
                  </p>
                </div>
              ) : (
                <p className="mt-6 flex items-baseline gap-1" data-testid="plan-price">
                  <span className="text-sm font-medium text-graphite-600">US$</span>
                  <span className="h-display text-4xl">{formatUsd(price, locale)}</span>
                  <span className="text-sm text-graphite-500">{interval === "year" ? t.perYear : t.perMonth}</span>
                </p>
              )}
              {interval === "year" && (
                <p className="mt-2 text-sm font-medium text-brand" data-testid="plan-monthly-equiv">
                  {fmt(t.monthlyEquiv, { v: pyg ? formatPyg(price / 12, pyg.rate) : `US$ ${formatUsd(Math.round((price / 12) * 100) / 100, locale)}` })}
                </p>
              )}
              <p className="mt-2 inline-flex w-fit items-center rounded-md bg-accent/15 px-2 py-1 text-xs font-medium text-graphite" data-testid="plan-per-day">
                {fmt(t.perDay, { v: perDay(price, interval === "year" ? 365 : 30) })}
              </p>
              <div className="mt-6 border-t border-mist-200 pt-5" data-testid="plan-covers">
                <p className="text-xs font-medium text-graphite-500">{t.covers}</p>
                <ul className="mt-3 grid grid-cols-2 gap-2">
                  {SPECIALTIES.map(({ key, Icon, heavy }) => {
                    const on = planCovers(p, heavy);
                    return (
                      <li
                        key={key}
                        className={clsx("flex items-center gap-2 rounded-md px-2.5 py-2 text-[13px]", on ? "bg-brand-soft/60 font-medium text-graphite" : "bg-mist/60 text-graphite-500 line-through")}
                      >
                        <Icon className={clsx("h-4 w-4 shrink-0", on ? "text-brand" : "text-graphite-500")} strokeWidth={1.75} aria-hidden="true" />
                        <span>{t.specialtyNames[key]}</span>
                        <span className="sr-only">{on ? t.compare.yes : t.compare.no}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
              <ul className="mt-5 flex-1 space-y-3">
                {planFeatures(p, t.features, accountType).map((f) => (
                  <li key={f} className="flex items-start gap-2.5 text-sm">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand" strokeWidth={2} aria-hidden="true" />
                    {f}
                  </li>
                ))}
              </ul>
              <ButtonLink href={hrefFor(p, interval)} variant={featured ? "primary" : "secondary"} className="mt-8 w-full">
                {p.price_monthly_usd > 0 ? fmt(t.ctaPaid, { plan: p.name.replace("TORQ ", "") }) : t.ctaFree}
              </ButtonLink>
            </article>
          );
        })}
      </div>
      {site && visible.length > 1 && <CompareTable t={t} plans={visible} locale={locale} pyg={pyg} interval={interval} featuredId={featuredId} tone={tone} />}
      <p className={clsx("mt-6 text-center text-xs", muted)}>{pyg ? t.footnotePyg : t.footnote}</p>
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
  pyg,
  interval,
  featuredId,
  tone,
}: {
  tone: "light" | "dark";
  t: Dictionary["pricing"];
  plans: Plan[];
  locale: "pt" | "es";
  pyg?: { rate: number; updatedAt: string | null } | null;
  interval: "month" | "year";
  featuredId: string;
}) {
  const c = t.compare;
  const yes = (on: boolean) =>
    on ? (
      <Check className="mx-auto h-5 w-5 text-brand" strokeWidth={2} aria-label={c.yes} />
    ) : (
      <Minus className="mx-auto h-5 w-5 text-mist-300" strokeWidth={2} aria-label={c.no} />
    );
  const price = (usd: number) => (
    <span className="block whitespace-nowrap">
      {pyg ? <span className="block font-semibold text-graphite">{formatPyg(usd, pyg.rate)}</span> : null}
      <span className={pyg ? "block text-xs text-graphite-500" : "block font-semibold text-graphite"}>US$ {formatUsd(usd, locale)}</span>
    </span>
  );
  const rows: { label: string; cell: (p: Plan) => React.ReactNode }[] = [
    { label: interval === "year" ? c.priceYear : c.price, cell: (p) => price(interval === "year" ? p.price_yearly_usd : p.price_monthly_usd) },
    ...SPECIALTIES.map(({ key, heavy }) => ({ label: t.specialtyNames[key], cell: (p: Plan) => yes(planCovers(p, heavy)) })),
    {
      label: c.accounts,
      cell: (p: Plan) => [planAllows(p, "mechanic") && c.mechanic, planAllows(p, "workshop") && c.workshop].filter(Boolean).join(" · "),
    },
    { label: c.queries, cell: (p) => (p.monthly_queries === null ? c.unlimited : new Intl.NumberFormat(locale === "pt" ? "pt-BR" : "es-PY").format(p.monthly_queries)) },
    { label: c.vehicles, cell: (p) => (p.max_vehicles === null ? c.vehiclesAll : String(p.max_vehicles)) },
    { label: c.media, cell: (p) => yes(Boolean(p.allow_media)) },
    { label: c.reports, cell: (p) => yes(Boolean(p.allow_reports)) },
    { label: c.workshopArea, cell: (p) => yes(Boolean(p.allow_workshop) && planAllows(p, "workshop")) },
    { label: c.team, cell: (p) => (p.allow_workshop && planAllows(p, "workshop") ? String(p.max_team_members) : "1") },
  ];
  return (
    <section className="mx-auto mt-14 max-w-6xl" aria-labelledby="compare-title" data-testid="plan-compare">
      <h3 id="compare-title" className={clsx("text-center font-display text-xl font-semibold", tone === "dark" && "text-white")}>{c.title}</h3>
      <p className={clsx("mt-2 text-center text-xs md:hidden", tone === "dark" ? "text-white/60" : "text-graphite-500")}>{c.hint}</p>
      <div className="mt-6 overflow-x-auto rounded-xl border border-mist-200 bg-white text-graphite">
        <table className="w-full min-w-[640px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-mist-200">
              <th scope="col" className="sticky left-0 z-10 bg-white px-4 py-4 text-left text-xs font-medium text-graphite-500">{c.feature}</th>
              {plans.map((p) => (
                <th key={p.id} scope="col" className={clsx("px-3 py-4 text-center font-display text-[13px] font-bold tracking-wide", p.id === featuredId && "text-brand")}>
                  {p.name.replace("TORQ ", "")}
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
