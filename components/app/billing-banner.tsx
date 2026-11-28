import Link from "@/components/app/app-link";
import { AlertTriangle, CalendarClock } from "lucide-react";
import { fmt } from "@/lib/i18n/format";
import type { Dictionary } from "@/lib/i18n/dictionaries/pt";

/** Aviso no topo do sistema quando há renovação a pagar ou pagamento em atraso. */
export function BillingBanner({ t, kind, plan, date }: { t: Dictionary["app"]["billing"]; kind: "past_due" | "renewal"; plan: string; date: string }) {
  const Icon = kind === "past_due" ? AlertTriangle : CalendarClock;
  return (
    <div
      role="status"
      className={
        kind === "past_due"
          ? "flex flex-col gap-2 border-b border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:px-8"
          : "flex flex-col gap-2 border-b border-mist-200 bg-white px-4 py-3 text-sm text-graphite-600 sm:flex-row sm:items-center sm:px-8"
      }
    >
      <span className="flex flex-1 items-start gap-2">
        <Icon className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        {fmt(kind === "past_due" ? t.bannerPastDue : t.bannerRenewal, { plan, date })}
      </span>
      <Link href="/conta/assinatura" className="font-medium text-brand hover:text-brand-dark">{t.bannerCta}</Link>
    </div>
  );
}
