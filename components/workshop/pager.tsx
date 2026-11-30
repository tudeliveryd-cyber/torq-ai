import Link from "@/components/app/app-link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { fmt } from "@/lib/i18n/format";

/** Contagem e navegação entre páginas de uma lista ("Mostrando 1–50 de 262"). */
export function Pager({
  page,
  pageSize,
  total,
  hrefFor,
  labels,
}: {
  page: number;
  pageSize: number;
  total: number;
  hrefFor: (page: number) => string;
  labels: { showing: string; prev: string; next: string };
}) {
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const last = Math.max(1, Math.ceil(total / pageSize));
  const nf = (n: number) => n.toLocaleString("pt-BR");
  return (
    <nav className="flex flex-wrap items-center justify-between gap-3 text-sm text-graphite-600" aria-label={labels.showing.split(" ")[0]} data-testid="pager">
      <p data-testid="pager-count">{fmt(labels.showing, { from: nf(from), to: nf(to), total: nf(total) })}</p>
      {last > 1 && (
        <div className="flex items-center gap-2">
          {page > 1 ? (
            <Link href={hrefFor(page - 1)} rel="prev" className={buttonClass("ghost", "sm", "border border-mist-200 bg-white")}>
              <ChevronLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              {labels.prev}
            </Link>
          ) : null}
          <span className="tabular-nums text-xs text-graphite-500">{page} / {last}</span>
          {page < last ? (
            <Link href={hrefFor(page + 1)} rel="next" className={buttonClass("ghost", "sm", "border border-mist-200 bg-white")}>
              {labels.next}
              <ChevronRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </Link>
          ) : null}
        </div>
      )}
    </nav>
  );
}
