"use client";

import { useState } from "react";
import clsx from "clsx";
import { Check } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { ButtonLink } from "@/components/ui/button";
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
    f.obd,
    ...(plan.allow_heavy ? [f.heavy] : []),
    f.history,
    ...(plan.allow_media ? [f.media] : []),
    ...(plan.allow_reports ? [f.reports] : []),
    ...(workshop ? [shared ? `${f.workshop} ${f.workshopAccounts}` : f.workshop] : []),
    ...(workshop && plan.max_team_members > 1 ? [shared ? `${fmt(f.team, { n: plan.max_team_members })} ${f.workshopAccounts}` : fmt(f.team, { n: plan.max_team_members })] : []),
  ];
}

export function Pricing({
  t,
  plans,
  locale,
  basePath,
  accountType,
  segment,
  pyg,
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
}) {
  const [tab, setTab] = useState<Segment>("light");
  const seg = segment ?? tab;
  const visible = plans.filter(
    (p) => p.id !== "free" && p.price_monthly_usd > 0 && (p.segment ?? "light") === seg && (!accountType || planAllows(p, accountType)),
  );
  const featuredId = seg === "heavy" ? "heavy" : accountType ? FEATURED_BY_TYPE[accountType] : FEATURED_PLAN;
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
      {!segment && (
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
      {seg === "heavy" && (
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
          visible.length === 1 ? "max-w-md" : visible.length === 2 ? "max-w-3xl md:grid-cols-2" : "max-w-5xl md:grid-cols-3",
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
                "relative flex flex-col rounded-xl border bg-white p-7",
                featured ? "border-brand shadow-card ring-1 ring-brand" : "border-mist-200",
              )}
            >
              {showBadge && <span className="eyebrow absolute -top-3 left-7 rounded bg-brand px-2 py-1 text-[11px] text-white">{t.popular}</span>}
              <p className="eyebrow text-[11px] text-brand">{t.audience[audienceOf(p)]}</p>
              <h3 className="mt-1 font-display text-lg font-bold tracking-wide">{p.name}</h3>
              <p className="mt-1 min-h-[40px] text-sm text-graphite-600">{t.descriptions[p.id] ?? p.description}</p>
              {pyg ? (
                <div className="mt-6" data-testid="plan-price">
                  <p className="flex flex-wrap items-baseline gap-x-1">
                    <span className="h-display text-[32px] leading-tight sm:text-4xl">{formatPyg(price, pyg.rate)}</span>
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
              <ul className="mt-6 flex-1 space-y-3 border-t border-mist-200 pt-6">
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
      <p className="mt-6 text-center text-xs text-graphite-500">{pyg ? t.footnotePyg : t.footnote}</p>
      {pyg && (
        <p className="mt-1 text-center text-xs text-graphite-500" data-testid="pyg-rate">
          {fmt(t.rateNote, {
            rate: new Intl.NumberFormat("es-PY").format(pyg.rate),
            date: pyg.updatedAt ? new Intl.DateTimeFormat(locale === "pt" ? "pt-BR" : "es-PY", { timeZone: "America/Asuncion" }).format(new Date(pyg.updatedAt)) : "-",
          })}
        </p>
      )}
    </div>
  );
}
