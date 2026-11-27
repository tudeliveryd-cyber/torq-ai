import clsx from "clsx";
import type { ReactNode } from "react";

/* Componentes de apresentação do painel (renderizados no servidor). */

export function AdminPage({ title, subtitle, actions, children }: { title: string; subtitle?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-8 sm:py-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="h-display text-[26px] leading-tight sm:text-3xl">{title}</h1>
          {subtitle && <p className="mt-1.5 text-[15px] text-graphite-600">{subtitle}</p>}
        </div>
        {actions}
      </div>
      {children}
    </div>
  );
}

export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "warn" | "brand" }) {
  return (
    <div className={clsx("min-w-0 rounded-xl border bg-white p-4 sm:p-5", tone === "warn" ? "border-amber-200" : "border-mist-200")}>
      <p className="eyebrow text-[10px] text-graphite-500">{label}</p>
      <p className={clsx("mt-2 h-display text-2xl", tone === "brand" && "text-brand")}>{value}</p>
      {hint && <p className="mt-1 text-xs text-graphite-500">{hint}</p>}
    </div>
  );
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "ok" | "warn" | "bad" | "neutral" | "brand" }) {
  return (
    <span
      className={clsx(
        "inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium",
        tone === "ok" && "border-emerald-200 bg-emerald-50 text-emerald-800",
        tone === "warn" && "border-amber-200 bg-amber-50 text-amber-900",
        tone === "bad" && "border-red-200 bg-red-50 text-red-800",
        tone === "brand" && "border-brand/30 bg-brand-soft text-brand-dark",
        tone === "neutral" && "border-mist-200 bg-mist text-graphite-600",
      )}
    >
      {children}
    </span>
  );
}

export const statusTone = (s: string): "ok" | "warn" | "bad" | "neutral" =>
  s === "active" || s === "paid" ? "ok" : s === "pending" ? "warn" : s === "past_due" || s === "failed" || s === "expired" ? "bad" : "neutral";

export function Table({ head, children, empty }: { head: string[]; children: ReactNode; empty?: string }) {
  return (
    <div className="overflow-hidden rounded-xl border border-mist-200 bg-white">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-mist/60 text-left">
            <tr>
              {head.map((h) => (
                <th key={h} className="eyebrow px-4 py-3 text-[10px] font-medium text-graphite-500">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-mist-200">{children}</tbody>
        </table>
      </div>
      {empty && <p className="px-4 py-6 text-center text-sm text-graphite-500">{empty}</p>}
    </div>
  );
}
