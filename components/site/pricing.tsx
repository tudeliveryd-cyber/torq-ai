"use client";

import { useState } from "react";
import clsx from "clsx";
import { Check } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { FEATURED_PLAN, formatUsd } from "@/lib/config/plans";
import { fmt } from "@/lib/i18n/format";
import type { Dictionary } from "@/lib/i18n/dictionaries/pt";
import type { Plan } from "@/lib/supabase/types";

export function planFeatures(plan: Plan, f: Dictionary["pricing"]["features"]) {
  return [
    plan.monthly_queries === null ? f.unlimitedQueries : fmt(f.queries, { n: plan.monthly_queries }),
    plan.max_vehicles === null ? f.unlimitedVehicles : fmt(f.vehicles, { n: plan.max_vehicles }),
    f.obd,
    f.history,
    ...(plan.allow_media ? [f.media] : []),
    ...(plan.allow_reports ? [f.reports] : []),
    ...(plan.allow_workshop ? [f.workshop] : []),
    ...(plan.allow_workshop && plan.max_team_members > 1 ? [fmt(f.team, { n: plan.max_team_members })] : []),
  ];
}

export function Pricing({
  t,
  plans,
  locale,
  basePath,
}: {
  t: Dictionary["pricing"];
  plans: Plan[];
  locale: "pt" | "es";
  /** Ex.: "/cadastro" ou "/conta/assinatura" (recebe ?plano=...&periodo=...) */
  basePath: string;
}) {
  const hrefFor = (planId: string, i: "month" | "year") =>
    planId === "free" ? basePath : `${basePath}?plano=${planId}&periodo=${i === "year" ? "anual" : "mensal"}`;
  const [interval, setInterval] = useState<"month" | "year">("month");
  const maxSave = Math.max(
    0,
    ...plans.filter((p) => p.price_monthly_usd > 0).map((p) => Math.round((1 - p.price_yearly_usd / (p.price_monthly_usd * 12)) * 100)),
  );

  return (
    <div>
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

      <div className="mx-auto mt-10 grid max-w-5xl gap-5 md:grid-cols-3">
        {plans.filter((p) => p.id !== "free" && p.price_monthly_usd > 0).map((p) => {
          const featured = p.id === FEATURED_PLAN;
          const price = interval === "year" ? p.price_yearly_usd : p.price_monthly_usd;
          return (
            <article
              key={p.id}
              className={clsx(
                "relative flex flex-col rounded-xl border bg-white p-7",
                featured ? "border-brand shadow-card ring-1 ring-brand" : "border-mist-200",
              )}
            >
              {featured && <span className="eyebrow absolute -top-3 left-7 rounded bg-brand px-2 py-1 text-[10px] text-white">{t.popular}</span>}
              <h3 className="font-display text-lg font-bold tracking-wide">{p.name}</h3>
              <p className="mt-1 min-h-[40px] text-sm text-graphite-600">{t.descriptions[p.id] ?? p.description}</p>
              <p className="mt-6 flex items-baseline gap-1">
                <span className="text-sm font-medium text-graphite-600">US$</span>
                <span className="h-display text-4xl">{formatUsd(price, locale)}</span>
                <span className="text-sm text-graphite-500">{interval === "year" ? t.perYear : t.perMonth}</span>
              </p>
              <ul className="mt-6 flex-1 space-y-3 border-t border-mist-200 pt-6">
                {planFeatures(p, t.features).map((f) => (
                  <li key={f} className="flex items-start gap-2.5 text-sm">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand" strokeWidth={2} aria-hidden="true" />
                    {f}
                  </li>
                ))}
              </ul>
              <ButtonLink href={hrefFor(p.id, interval)} variant={featured ? "primary" : "secondary"} className="mt-8 w-full">
                {p.price_monthly_usd > 0 ? fmt(t.ctaPaid, { plan: p.name.replace("TORQ ", "") }) : t.ctaFree}
              </ButtonLink>
            </article>
          );
        })}
      </div>
      <p className="mt-6 text-center text-xs text-graphite-500">{t.footnote}</p>
    </div>
  );
}
