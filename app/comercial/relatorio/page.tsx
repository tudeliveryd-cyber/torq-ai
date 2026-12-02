import clsx from "clsx";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "@/components/app/app-link";
import { AdminPage, Stat } from "@/components/admin/ui";
import { AdminVisitRow } from "@/components/admin/sales-visit-row";
import { requireSales } from "@/lib/sales-auth";
import { asuncionParts, todayAsuncion, type SalesRep, type SalesVisit } from "@/lib/sales";
import { fmtDateShort, fmtDayLong, fmtGs } from "@/lib/sales-labels";

export const metadata = { title: "Relatório de atendimentos" };
export const dynamic = "force-dynamic";

const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
function range(view: string, d: string): [string, string] {
  if (view === "semana") {
    const wd = (new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7;
    const start = addDays(d, -wd);
    return [start, addDays(start, 6)];
  }
  if (view === "mes") {
    const start = `${d.slice(0, 7)}-01`;
    const next = new Date(Date.parse(`${start}T12:00:00Z`)); next.setUTCMonth(next.getUTCMonth() + 1);
    return [start, addDays(next.toISOString().slice(0, 10), -1)];
  }
  return [d, d];
}

/** Números de um grupo de visitas: agendadas, concluídas (agendadas realizadas), extras e total de atendimentos. */
function tally(list: SalesVisit[]) {
  // Agendadas: visitas da agenda que não foram canceladas nem excluídas (a realizada conta mesmo se excluída depois)
  const scheduled = list.filter((v) => !v.unscheduled && v.status !== "canceled" && (!v.deleted_at || v.status === "done"));
  const done = scheduled.filter((v) => v.status === "done");
  const extras = list.filter((v) => v.unscheduled && v.status === "done");
  const notDone = scheduled.filter((v) => v.status === "not_done").length;
  const open = scheduled.filter((v) => v.status === "scheduled").length;
  const attended = [...done, ...extras];
  const amount = attended.reduce((s, v) => s + Number(v.amount ?? 0), 0);
  return { scheduled: scheduled.length, done: done.length, extras: extras.length, total: attended.length, notDone, open, amount, attended };
}

export default async function SalesReport({ searchParams }: { searchParams: Promise<{ v?: string; d?: string; rep?: string }> }) {
  const { supabase } = await requireSales();
  const sp = await searchParams;
  const view = ["dia", "semana", "mes"].includes(sp.v ?? "") ? sp.v! : "dia";
  const today = todayAsuncion();
  const d = /^\d{4}-\d{2}-\d{2}$/.test(sp.d ?? "") ? sp.d! : today;
  const rep = /^[0-9a-f-]{36}$/i.test(sp.rep ?? "") ? sp.rep! : "";
  const [from, to] = range(view, d);
  let q = supabase.from("sales_visits").select("*").gte("scheduled_at", `${from}T00:00:00-03:00`).lte("scheduled_at", `${to}T23:59:59-03:00`).order("scheduled_at").limit(5000);
  if (rep) q = q.eq("rep_id", rep);
  const [{ data, error }, { data: repRows }] = await Promise.all([q, supabase.from("sales_reps").select("id, name, active").order("name")]);
  const visits = (data ?? []) as SalesVisit[];
  const reps = (repRows ?? []) as Pick<SalesRep, "id" | "name" | "active">[];
  const repName = new Map(reps.map((r) => [r.id, r.name]));
  const all = tally(visits);

  const days = new Map<string, SalesVisit[]>();
  for (const v of visits) {
    const k = asuncionParts(v.scheduled_at).date;
    days.set(k, [...(days.get(k) ?? []), v]);
  }
  const byRep = reps
    .map((r) => ({ r, t: tally(visits.filter((v) => v.rep_id === r.id)) }))
    .filter((x) => x.t.scheduled || x.t.extras);

  const step = view === "mes" ? 30 : view === "semana" ? 7 : 1;
  const prev = view === "mes" ? `${new Date(Date.parse(`${from}T12:00:00Z`) - 864e5).toISOString().slice(0, 7)}-01` : addDays(d, -step);
  const next = view === "mes" ? addDays(to, 1) : addDays(d, step);
  const href = (o: Record<string, string>) => {
    const p = new URLSearchParams({ v: view, d, ...(rep ? { rep } : {}), ...o });
    for (const [k, val] of [...p.entries()]) if (!val) p.delete(k);
    return `/comercial/relatorio?${p.toString()}`;
  };
  const title = view === "dia" ? fmtDayLong(`${d}T12:00:00-03:00`, "pt") : view === "semana" ? `Semana de ${from.slice(8)}/${from.slice(5, 7)} a ${to.slice(8)}/${to.slice(5, 7)}` : new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${from}T12:00:00Z`)).replace(/^./, (c) => c.toUpperCase());
  const history = [...all.attended].sort((a, b) => b.scheduled_at.localeCompare(a.scheduled_at));
  const th = "px-2.5 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-graphite-500";
  const td = "px-2.5 py-2 tabular-nums";

  return (
    <AdminPage title="Relatório de atendimentos" subtitle="Visitas agendadas que foram feitas e visitas extras (sem agendamento), somadas no total de atendimentos.">
      {error && <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Este relatório precisa da migração 24 no Supabase.</p>}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-mist-200/70 p-1 lg:inline-grid">
          {[["dia", "Dia"], ["semana", "Semana"], ["mes", "Mês"]].map(([k, l]) => (
            <Link key={k} href={href({ v: k })} className={clsx("flex min-h-[40px] items-center justify-center rounded-lg px-4 text-sm font-semibold", view === k ? "bg-white shadow-[0_1px_2px_rgba(16,24,40,.08)]" : "text-graphite-600")}>{l}</Link>
          ))}
        </div>
        <form className="grid grid-cols-2 gap-2 sm:flex" data-testid="report-filters">
          <input type="hidden" name="v" value={view} />
          <input type="hidden" name="d" value={d} />
          <select name="rep" defaultValue={rep} className="h-11 rounded-lg border border-mist-200 bg-white px-3 text-sm">
            <option value="">Todos os vendedores</option>
            {reps.map((r) => <option key={r.id} value={r.id}>{r.name}{r.active ? "" : " (inativo)"}</option>)}
          </select>
          <button className="h-11 rounded-lg bg-graphite px-4 text-sm font-semibold text-white">Filtrar</button>
        </form>
      </div>
      <div className="flex items-center justify-between gap-2">
        <Link href={href({ d: prev })} className="flex h-10 w-10 items-center justify-center rounded-lg border border-mist-200 bg-white" aria-label="Anterior"><ChevronLeft className="h-4 w-4" /></Link>
        <div className="text-center">
          <p className="font-semibold" data-testid="report-title">{title}</p>
          {d !== today && <Link href={href({ d: today })} className="text-xs font-medium text-brand">Voltar para hoje</Link>}
        </div>
        <Link href={href({ d: next })} className="flex h-10 w-10 items-center justify-center rounded-lg border border-mist-200 bg-white" aria-label="Próximo"><ChevronRight className="h-4 w-4" /></Link>
      </div>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4" data-testid="report-stats">
        <Stat label="Total de atendimentos" value={<span data-testid="stat-total">{all.total}</span>} hint="concluídos + extras" tone="brand" />
        <Stat label="Agendados" value={<span data-testid="stat-scheduled">{all.scheduled}</span>} hint={[all.open ? `${all.open} pendente(s)` : null, all.notDone ? `${all.notDone} não realizado(s)` : null].filter(Boolean).join(" · ") || "na agenda"} />
        <Stat label="Concluídos" value={<span data-testid="stat-done">{all.done}</span>} hint={all.scheduled ? `${Math.round((all.done / all.scheduled) * 100)}% dos agendados` : "agendados realizados"} />
        <Stat label="Extras" value={<span data-testid="stat-extras">{all.extras}</span>} hint="sem agendamento" />
      </section>
      {all.amount > 0 && <p className="text-sm text-graphite-600" data-testid="report-amount">Valor registrado nos atendimentos: <b>{fmtGs(all.amount)}</b></p>}

      {view !== "dia" && days.size > 0 && (
        <section className="overflow-x-auto rounded-xl border border-mist-200 bg-white" data-testid="report-days">
          <table className="w-full min-w-[320px] text-sm">
            <thead className="border-b border-mist-200"><tr><th className={th}>Dia</th><th className={th}>Agend.</th><th className={th}>Concl.</th><th className={th}>Extras</th><th className={th}>Total</th></tr></thead>
            <tbody>
              {[...days.entries()].map(([day, list]) => {
                const t = tally(list);
                return (
                  <tr key={day} className="border-b border-mist-200 last:border-0">
                    <td className="px-3 py-2"><Link href={href({ v: "dia", d: day })} className="underline-offset-2 hover:underline">{fmtDateShort(`${day}T12:00:00-03:00`, "pt").slice(0, 5)}</Link></td>
                    <td className={td}>{t.scheduled}</td><td className={td}>{t.done}</td><td className={td}>{t.extras}</td><td className={clsx(td, "font-semibold")}>{t.total}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}

      {!rep && byRep.length > 0 && (
        <section className="overflow-x-auto rounded-xl border border-mist-200 bg-white" data-testid="report-reps">
          <table className="w-full min-w-[320px] text-sm">
            <thead className="border-b border-mist-200"><tr><th className={th}>Vendedor</th><th className={th}>Agend.</th><th className={th}>Concl.</th><th className={th}>Extras</th><th className={th}>Total</th></tr></thead>
            <tbody>
              {byRep.map(({ r, t }) => (
                <tr key={r.id} className="border-b border-mist-200 last:border-0">
                  <td className="px-3 py-2"><Link href={href({ rep: r.id })} className="underline-offset-2 hover:underline">{r.name}</Link></td>
                  <td className={td}>{t.scheduled}</td><td className={td}>{t.done}</td><td className={td}>{t.extras}</td><td className={clsx(td, "font-semibold")}>{t.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section className="space-y-2" data-testid="report-history">
        <h2 className="text-sm font-semibold text-graphite-600">Histórico dos atendimentos realizados</h2>
        {history.length ? (
          history.map((v) => <AdminVisitRow key={v.id} v={v} rep={repName.get(v.rep_id)} date={view !== "dia" ? fmtDateShort(v.scheduled_at, "pt").slice(0, 5) : undefined} />)
        ) : (
          <p className="rounded-xl border border-dashed border-mist-200 bg-white px-6 py-10 text-center text-graphite-600">Nenhum atendimento realizado neste período.</p>
        )}
      </section>
    </AdminPage>
  );
}
