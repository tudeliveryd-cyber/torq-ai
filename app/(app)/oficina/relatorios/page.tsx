import Link from "@/components/app/app-link";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { getDictionary } from "@/lib/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getMyWorkshop, localDay, numTag, shopDate, shopMoney, workshopTz } from "@/lib/workshop";
import { monthReport, validMonth } from "@/lib/workshop-report";

/** A tela mostra as últimas entregas; a lista completa do mês fica no CSV (mantém a página leve no celular). */
const LIST_MAX = 200;

const shift = (month: string, n: number) => {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
};

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const [{ t, locale }, mine, sp] = await Promise.all([getDictionary(), getMyWorkshop(), searchParams]);
  if (!mine?.workshop) return null; // o layout mostra o cadastro da oficina
  // Dados financeiros: somente o responsável pela oficina
  if (mine.role !== "owner") return <p className="rounded-xl border border-mist-200 bg-white px-6 py-10 text-center text-sm text-graphite-600" data-testid="owner-only">{t.app.workshop.errors.owner_only}</p>;
  const ws = mine.workshop;
  const w = t.app.workshop;
  const r = w.reports;
  const tz = workshopTz(ws.country);
  const month = validMonth(sp.mes) ?? localDay(new Date(), tz).slice(0, 7);
  const supabase = await createClient();
  const rep = await monthReport(supabase, ws.id, month, tz);
  const money = (n: number) => shopMoney(n, ws.currency, locale);
  const title = new Intl.DateTimeFormat(numTag(locale), { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-15T12:00:00Z`)).replace(/^./, (c) => c.toUpperCase());
  const stats = [
    [r.ordersOpened, String(rep.opened)],
    [r.ordersDelivered, String(rep.delivered)],
    [r.revenue, money(rep.revenue)],
    [r.avgTicket, money(rep.avgTicket)],
    [r.labor, money(rep.labor)],
    [r.parts, money(rep.parts)],
    [r.appointments, String(rep.appointments)],
    [r.noShows, String(rep.noShows)],
  ];
  const hasData = rep.opened + rep.delivered + rep.appointments > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="h-display text-2xl">{r.title}</h1>
        <div className="flex w-full items-center gap-1 sm:w-auto">
          <Link href={`/oficina/relatorios?mes=${shift(month, -1)}`} className={buttonClass("ghost", "sm", "border border-mist-200 bg-white px-2")} aria-label="‹">
            <ChevronLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </Link>
          <span className="flex-1 whitespace-nowrap text-center text-sm font-medium sm:min-w-40 sm:flex-none">{title}</span>
          <Link href={`/oficina/relatorios?mes=${shift(month, 1)}`} className={buttonClass("ghost", "sm", "border border-mist-200 bg-white px-2")} aria-label="›">
            <ChevronRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </Link>
          <a href={`/api/oficina/relatorios?mes=${month}`} className={buttonClass("secondary", "sm", "ml-2 whitespace-nowrap")} aria-label={r.exportCsv}>
            <Download className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span className="hidden sm:inline">{r.exportCsv}</span><span className="sm:hidden">CSV</span>
          </a>
        </div>
      </div>

      {!hasData ? (
        <p className="rounded-xl border border-dashed border-mist-300 bg-white px-6 py-12 text-center text-sm text-graphite-600">{r.noData}</p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {stats.map(([label, value]) => (
              <div key={label} className="rounded-xl border border-mist-200 bg-white p-4">
                <dt className="text-[12.5px] font-medium text-graphite-500">{label}</dt>
                <dd className="mt-1.5 text-[22px] font-semibold tabular-nums tracking-tight">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-mist-200 bg-white p-5">
              <h2 className="mb-3 font-semibold">{r.byStatus}</h2>
              <ul className="space-y-2 text-sm">
                {Object.entries(w.orders.status).map(([k, label]) => {
                  const n = rep.byStatus[k] ?? 0;
                  const pct = rep.opened ? (n / rep.opened) * 100 : 0;
                  return (
                    <li key={k}>
                      <div className="flex justify-between"><span>{label}</span><span className="tabular-nums">{n}</span></div>
                      <div className="mt-1 h-1.5 rounded-full bg-mist"><div className="h-1.5 rounded-full bg-brand" style={{ width: `${pct}%` }} /></div>
                    </li>
                  );
                })}
              </ul>
            </section>
            <section className="rounded-xl border border-mist-200 bg-white p-5">
              <h2 className="mb-3 font-semibold">{r.topServices}</h2>
              {rep.topServices.length === 0 ? (
                <p className="text-sm text-graphite-600">{r.noData}</p>
              ) : (
                <ol className="divide-y divide-mist-200 text-sm">
                  {rep.topServices.map((s) => (
                    <li key={s.description} className="flex justify-between py-2"><span>{s.description}</span><span className="tabular-nums">{s.count}</span></li>
                  ))}
                </ol>
              )}
            </section>
          </div>
          {rep.deliveredOrders.length > 0 && (
            <section className="overflow-hidden rounded-xl border border-mist-200 bg-white">
              <h2 className="border-b border-mist-200 px-5 py-4 font-semibold">{r.ordersDelivered}</h2>
              <ul className="divide-y divide-mist-200 text-sm">
                {rep.deliveredOrders.slice(-LIST_MAX).map((o) => (
                  <li key={o.id}>
                    <Link href={`/oficina/os/${o.id}`} className="flex gap-4 px-5 py-2.5 hover:bg-mist">
                      <span className="w-14 tabular-nums">#{o.number}</span>
                      <span className="hidden w-24 text-graphite-500 sm:block">{shopDate(o.closed_at, locale, tz)}</span>
                      <span className="min-w-0 flex-1 truncate">{o.client} · {o.vehicle}</span>
                      <span className="tabular-nums">{money(o.total)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              {rep.deliveredOrders.length > LIST_MAX && (
                <p className="border-t border-mist-200 px-5 py-3 text-xs text-graphite-500" data-testid="report-list-more">
                  {r.listMore.replace("{shown}", String(LIST_MAX)).replace("{total}", String(rep.deliveredOrders.length))}
                </p>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
