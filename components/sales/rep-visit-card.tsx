import clsx from "clsx";
import { ChevronRight, MapPin, MessageCircle, Phone, Users, Wrench } from "lucide-react";
import Link from "next/link";
import type { SalesVisit } from "@/lib/sales";
import { KIND, STATUS, fmtTime } from "@/lib/sales-labels";

const ICON = { visit: Users, call: Phone, whatsapp: MessageCircle, install: Wrench };

/** Cartão de uma atividade na agenda do vendedor. */
export function RepVisitCard({ v, token, overdue, last, showDate, lang = "es" }: { v: SalesVisit; token: string; overdue?: boolean; last?: string | null; showDate?: string; lang?: "es" | "pt" }) {
  const t = (es: string, pt: string) => (lang === "pt" ? pt : es);
  const Icon = ICON[v.kind] ?? Users;
  return (
    <Link
      href={`/v/${token}/${v.id}`}
      className={clsx("flex items-center gap-3 rounded-2xl border p-4 active:bg-mist", overdue ? "border-red-300 bg-white" : v.kind === "install" ? "border-emerald-600/40 bg-emerald-50/60" : "border-mist-200 bg-white")}
      data-testid="rep-visit"
    >
      <div className="flex w-14 shrink-0 flex-col items-center">
        <span className={clsx("text-[17px] font-semibold tabular-nums", overdue ? "text-red-700" : "text-graphite")}>{fmtTime(v.scheduled_at)}</span>
        {showDate && <span className="text-[11px] text-graphite-500">{showDate}</span>}
      </div>
      <div className="min-w-0 flex-1 border-l border-mist-200 pl-3">
        <p className="truncate text-[15px] font-semibold">{v.business_name}</p>
        <p className="mt-0.5 flex items-center gap-1.5 truncate text-[13px] text-graphite-600">
          <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          {KIND[lang][v.kind]}
          {v.city && (
            <>
              <MapPin className="ml-1 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span className="truncate">{v.city}</span>
            </>
          )}
        </p>
        {v.kind === "install" && <p className="mt-1 text-[12px] font-semibold text-emerald-800">{t("Instalación de cliente que ya contrató", "Instalação de cliente que já contratou")}</p>}
        {v.parent_id && v.kind !== "install" && <p className="mt-1 text-[12px] font-medium text-brand">{t("Retorno", "Retorno")}{last ? t(` · último contacto ${last}`, ` · último contato ${last}`) : ""}</p>}
        {overdue && <p className="mt-1 text-[12px] font-medium text-red-700">{t("Atrasada: registre cómo fue o reprograme", "Atrasada: registre como foi ou reagende")}</p>}
        {v.status !== "scheduled" && <p className="mt-1 text-[12px] text-graphite-500">{STATUS[lang][v.status]}{v.unscheduled ? " · Visita extra" : ""}</p>}
      </div>
      <ChevronRight className="h-5 w-5 shrink-0 text-graphite-500" strokeWidth={1.75} aria-hidden="true" />
    </Link>
  );
}
