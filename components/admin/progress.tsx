import clsx from "clsx";
import { Check, Circle } from "lucide-react";
import type { Step } from "@/lib/customer-progress";

/** Barra de progresso com X de 8 passos. */
export function ProgressBar({ steps, compact }: { steps: Step[]; compact?: boolean }) {
  const done = steps.filter((s) => s.done).length;
  const pct = Math.round((done / steps.length) * 100);
  return (
    <div className={clsx("min-w-0", compact ? "w-full" : "w-full")}>
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-graphite-600">{done} de {steps.length} passos</span>
        <span className="tabular-nums text-graphite-500">{pct}%</span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-mist-200" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className={clsx("h-full rounded-full", pct >= 75 ? "bg-emerald-600" : pct >= 50 ? "bg-brand" : "bg-amber-500")} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** Lista dos passos com check. */
export function StepList({ steps }: { steps: Step[] }) {
  return (
    <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2" data-testid="progress-steps">
      {steps.map((s) => (
        <li key={s.key} className={clsx("flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-sm", s.done ? "border-emerald-200 bg-emerald-50/60" : "border-mist-200 bg-white")} data-done={s.done ? "1" : "0"}>
          {s.done ? (
            <Check className="h-4 w-4 shrink-0 text-emerald-700" strokeWidth={2} aria-hidden="true" />
          ) : (
            <Circle className="h-4 w-4 shrink-0 text-graphite-500" strokeWidth={1.75} aria-hidden="true" />
          )}
          <span className={s.done ? "text-graphite" : "text-graphite-600"}>{s.label}</span>
          <span className="sr-only">{s.done ? "feito" : "pendente"}</span>
        </li>
      ))}
    </ul>
  );
}

/** Pontos compactos (8 bolinhas) para listas. */
export function StepDots({ steps }: { steps: Step[] }) {
  return (
    <span className="flex gap-1" aria-label={`${steps.filter((s) => s.done).length} de ${steps.length} passos`}>
      {steps.map((s) => (
        <span key={s.key} title={s.label} className={clsx("h-2 w-2 rounded-full", s.done ? "bg-emerald-600" : "bg-mist-200")} />
      ))}
    </span>
  );
}
