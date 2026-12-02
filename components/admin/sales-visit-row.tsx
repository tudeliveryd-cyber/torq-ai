import clsx from "clsx";
import Link from "@/components/app/app-link";
import { Badge } from "@/components/admin/ui";
import type { SalesVisit } from "@/lib/sales";
import { INTEREST, KIND, STATUS, fmtGs, fmtTime, interestTone, statusTone } from "@/lib/sales-labels";

/** Linha de uma atividade na agenda do admin. */
export function AdminVisitRow({ v, rep, overdue, date }: { v: SalesVisit; rep?: string; overdue?: boolean; date?: string }) {
  return (
    <Link href={`/comercial/visita/${v.id}`} className={clsx("flex items-center gap-4 rounded-xl border bg-white p-4 hover:border-graphite-500", overdue ? "border-red-300" : v.kind === "install" ? "border-emerald-600/40 bg-emerald-50/50" : "border-mist-200")} data-testid="admin-visit">
      <div className="w-16 shrink-0 text-center">
        <p className={clsx("text-[17px] font-semibold tabular-nums", overdue && "text-red-700")}>{fmtTime(v.scheduled_at)}</p>
        {date && <p className="text-[11px] text-graphite-500">{date}</p>}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{v.business_name}</p>
        <p className="truncate text-sm text-graphite-600">{[KIND.pt[v.kind], rep, v.city].filter(Boolean).join(" · ")}</p>
        {v.result_notes && <p className="mt-1 line-clamp-2 text-sm text-graphite-600">{v.result_notes}</p>}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <Badge tone={overdue ? "warn" : statusTone(v.status)}>{overdue ? "Atrasada" : STATUS.pt[v.status]}</Badge>
        {v.kind === "install" ? <Badge tone="ok">Instalação</Badge> : v.parent_id && <Badge tone="brand">Retorno</Badge>}
        {v.unscheduled && <Badge tone="brand">Extra</Badge>}
        {v.amount ? <Badge tone="ok">{fmtGs(Number(v.amount))}</Badge> : null}
        {v.deleted_at && <Badge tone="bad">Excluída</Badge>}
        {v.interest && <Badge tone={interestTone(v.interest)}>{INTEREST.pt[v.interest]}</Badge>}
      </div>
    </Link>
  );
}
