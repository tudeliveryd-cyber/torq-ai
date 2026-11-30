"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import clsx from "clsx";
import { AlertTriangle, Car, ChevronDown, ClipboardList, Loader2, OctagonAlert, Plus, RefreshCw, X } from "lucide-react";
import type { Diagnosis, Likelihood } from "@/lib/ai/diagnosis-types";
import type { Dictionary } from "@/lib/i18n/dictionaries/pt";
import type { Locale } from "@/lib/i18n/config";
import { fmt } from "@/lib/i18n/format";
import { formatRelative } from "@/lib/format";

type T = Dictionary["app"]["diagnosis"];
export type DiagnosisState = "idle" | "loading" | "error";

const likelihoodWidth: Record<Likelihood, string> = { high: "w-full", medium: "w-2/3", low: "w-1/3" };

export function statusTone(d: Diagnosis | null) {
  if (!d) return "bg-mist-300";
  if (d.safety.level === "stop") return "bg-red-500";
  if (d.status === "hypotheses") return "bg-brand";
  if (d.status === "insufficient_data") return "bg-amber-500";
  return "bg-graphite-500";
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-mist-200 px-5 py-5">
      <h3 className="eyebrow mb-3 text-graphite-500">{title}</h3>
      {children}
    </section>
  );
}

function DiagnosisBody({
  t,
  diagnosis,
  saveVehicleHref,
}: {
  t: T;
  diagnosis: Diagnosis;
  saveVehicleHref: string | null;
}) {
  const [openCause, setOpenCause] = useState<number | null>(0);
  const v = diagnosis.vehicle;
  const vehicleText = [v.make, v.model, v.engine, v.year].filter(Boolean).join(" ");

  return (
    <div>
      <div className="px-5 pb-5">
        <p className="text-[15px] leading-relaxed">{diagnosis.summary}</p>
      </div>

      {diagnosis.safety.level !== "ok" && diagnosis.safety.message && (
        <div
          className={clsx(
            "mx-5 mb-5 flex gap-3 rounded-lg border p-4 text-sm",
            diagnosis.safety.level === "stop" ? "border-red-200 bg-red-50 text-red-800" : "border-amber-200 bg-amber-50 text-amber-900",
          )}
          role="alert"
        >
          {diagnosis.safety.level === "stop" ? (
            <OctagonAlert className="h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <AlertTriangle className="h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          )}
          <div>
            <p className="font-semibold">{t.safety[diagnosis.safety.level]}</p>
            <p className="mt-0.5 leading-relaxed">{diagnosis.safety.message}</p>
          </div>
        </div>
      )}

      <Section title={t.vehicle}>
        <div className="flex items-center gap-3">
          <Car className="h-4 w-4 shrink-0 text-graphite-500" strokeWidth={1.75} aria-hidden="true" />
          <p className={clsx("text-sm", !vehicleText && "text-graphite-500")}>{vehicleText || t.vehicleUnknown}</p>
        </div>
        {saveVehicleHref && (
          <Link
            href={saveVehicleHref}
            className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-md border border-mist-200 px-2.5 text-xs font-medium hover:border-graphite-500"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            {t.saveVehicle}
          </Link>
        )}
      </Section>

      {diagnosis.symptoms.length > 0 && (
        <Section title={t.symptoms}>
          <ul className="space-y-1.5 text-sm">
            {diagnosis.symptoms.map((s) => (
              <li key={s} className="flex gap-2">
                <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-graphite-500" aria-hidden="true" />
                {s}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {(diagnosis.photo_findings?.length ?? 0) > 0 && (
        <Section title={t.photoFindings}>
          <ul className="space-y-1.5 text-sm">
            {diagnosis.photo_findings!.map((f) => (
              <li key={f} className="flex gap-2">
                <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-graphite-500" aria-hidden="true" />
                {f}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {diagnosis.codes.length > 0 && (
        <Section title={t.codes}>
          <ul className="space-y-3">
            {diagnosis.codes.map((c) => (
              <li key={c.code} className="rounded-lg border border-mist-200 p-3">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-graphite px-2 py-0.5 tabular-nums text-xs font-medium text-white">{c.code}</span>
                  {c.scope === "manufacturer" && <span className="text-[11px] text-graphite-500">{t.manufacturer}</span>}
                </div>
                {c.reference && (
                  <p className="mt-2 text-xs">
                    <span className="font-medium text-graphite-600">{t.saeReference}: </span>
                    {c.reference}
                  </p>
                )}
                <p className="mt-1.5 text-sm leading-relaxed text-graphite-600">{c.meaning}</p>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title={t.causes}>
        {diagnosis.causes.length === 0 ? (
          <p className="text-sm text-graphite-500">{t.noCauses}</p>
        ) : (
          <ol className="space-y-2">
            {diagnosis.causes.map((c, i) => {
              const open = openCause === i;
              return (
                <li key={`${c.title}-${i}`} className="overflow-hidden rounded-lg border border-mist-200">
                  <button
                    type="button"
                    onClick={() => setOpenCause(open ? null : i)}
                    aria-expanded={open}
                    className="flex w-full items-start gap-3 px-3.5 py-3 text-left hover:bg-mist/50"
                  >
                    <span className="mt-0.5 tabular-nums text-xs text-graphite-500">{String(i + 1).padStart(2, "0")}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{c.title}</span>
                      <span className="mt-1.5 flex items-center gap-2">
                        <span className="h-1 w-16 overflow-hidden rounded-full bg-mist">
                          <span className={clsx("block h-full rounded-full", likelihoodWidth[c.likelihood], c.likelihood === "high" ? "bg-brand" : c.likelihood === "medium" ? "bg-graphite-500" : "bg-mist-300")} />
                        </span>
                        <span className="tabular-nums text-[11px] text-graphite-500">{t.likelihood[c.likelihood]}</span>
                      </span>
                    </span>
                    <ChevronDown className={clsx("mt-0.5 h-4 w-4 shrink-0 text-graphite-500 transition-transform", open && "rotate-180")} strokeWidth={1.75} aria-hidden="true" />
                  </button>
                  {open && (
                    <div className="border-t border-mist-200 bg-mist/40 px-3.5 py-3 text-sm">
                      <p className="leading-relaxed text-graphite-600">{c.rationale}</p>
                      {c.tests.length > 0 && (
                        <>
                          <p className="eyebrow mb-2 mt-4 text-[11px] text-graphite-500">{t.tests}</p>
                          <ol className="space-y-3">
                            {c.tests.map((test, j) => (
                              <li key={j} className="rounded-md border border-mist-200 bg-white p-3">
                                <p className="font-medium">{test.name}</p>
                                <p className="mt-1 leading-relaxed text-graphite-600">{test.procedure}</p>
                                {test.expected_result && (
                                  <p className="mt-2 text-xs">
                                    <span className="font-medium">{t.expected}: </span>
                                    {test.expected_result}
                                  </p>
                                )}
                                {test.tools && (
                                  <p className="mt-1 text-xs text-graphite-500">
                                    <span className="font-medium">{t.tools}: </span>
                                    {test.tools}
                                  </p>
                                )}
                              </li>
                            ))}
                          </ol>
                        </>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </Section>

      {diagnosis.missing_info.length > 0 && (
        <Section title={t.missing}>
          <ul className="space-y-1.5 text-sm">
            {diagnosis.missing_info.map((m) => (
              <li key={m} className="flex gap-2">
                <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-amber-500" aria-hidden="true" />
                {m}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {diagnosis.next_step && (
        <Section title={t.nextStep}>
          <p className="text-sm leading-relaxed">{diagnosis.next_step}</p>
        </Section>
      )}

      <p className="border-t border-mist-200 px-5 py-4 text-xs text-graphite-500">{t.disclaimer}</p>
    </div>
  );
}

/** Painel lateral com a ficha de diagnóstico (gaveta em todas as telas). */
export function DiagnosisDrawer({
  t,
  locale,
  diagnosis,
  updatedAt,
  state,
  open,
  onClose,
  onRetry,
  saveVehicleHref,
  closeLabel,
  footer,
}: {
  footer?: React.ReactNode;
  closeLabel: string;
  t: T;
  locale: Locale;
  diagnosis: Diagnosis | null;
  updatedAt: string | null;
  state: DiagnosisState;
  open: boolean;
  onClose: () => void;
  onRetry: () => void;
  saveVehicleHref: string | null;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={t.title}>
      <button type="button" className="absolute inset-0 bg-graphite/40" onClick={onClose} aria-label={closeLabel} />
      <aside className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-white shadow-2xl">
        <div className="flex h-14 items-center justify-between border-b border-mist-200 px-5 lg:h-16">
          <div className="flex items-center gap-2.5">
            <ClipboardList className="h-5 w-5 text-graphite-600" strokeWidth={1.75} aria-hidden="true" />
            <h2 className="font-semibold">{t.title}</h2>
          </div>
          <button type="button" onClick={onClose} className="rounded-md p-2 hover:bg-mist" aria-label={closeLabel}>
            <X className="h-5 w-5" strokeWidth={1.75} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          <div className="flex items-center justify-between gap-3 px-5 py-4">
            {diagnosis ? (
              <span className="inline-flex items-center gap-2 rounded-full border border-mist-200 px-3 py-1 text-xs font-medium">
                <span className={clsx("h-2 w-2 rounded-full", statusTone(diagnosis))} aria-hidden="true" />
                {t.status[diagnosis.status]}
              </span>
            ) : (
              <span />
            )}
            {state === "loading" ? (
              <span className="flex items-center gap-1.5 text-xs text-graphite-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                {t.updating}
              </span>
            ) : updatedAt ? (
              <span className="text-xs text-graphite-500" suppressHydrationWarning>{fmt(t.updated, { time: formatRelative(updatedAt, locale) })}</span>
            ) : null}
          </div>

          {state === "error" && (
            <div className="mx-5 mb-4 flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {t.error}
              <button type="button" onClick={onRetry} className="inline-flex items-center gap-1 font-medium">
                <RefreshCw className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                {t.retry}
              </button>
            </div>
          )}

          {diagnosis ? (
            <DiagnosisBody t={t} diagnosis={diagnosis} saveVehicleHref={saveVehicleHref} />
          ) : state === "loading" ? (
            <div className="space-y-3 px-5" aria-hidden="true">
              <div className="h-4 w-3/4 animate-pulse rounded bg-mist" />
              <div className="h-4 w-1/2 animate-pulse rounded bg-mist" />
              <div className="h-24 animate-pulse rounded-lg bg-mist" />
            </div>
          ) : null}
        </div>
        {footer && <div className="border-t border-mist-200 bg-white p-4">{footer}</div>}
      </aside>
    </div>
  );
}
