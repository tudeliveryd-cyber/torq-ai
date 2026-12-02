import clsx from "clsx";
import { ChevronLeft, ChevronRight, ClipboardPlus, Plus, Trash2 } from "lucide-react";
import Link from "@/components/app/app-link";
import { AdminPage, Stat } from "@/components/admin/ui";
import { AdminVisitRow } from "@/components/admin/sales-visit-row";
import { requireSales } from "@/lib/sales-auth";
import { asuncionParts, isAlive, todayAsuncion, type SalesRep, type SalesVisit } from "@/lib/sales";
import { fmtDayLong } from "@/lib/sales-labels";

export const metadata = { title: "Agenda comercial" };
export const dynamic = "force-dynamic";

const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
function range(view: string, d: string): [string, string] {
  if (view === "semana") {
    const wd = (new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7; // segunda = 0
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

export default async function SalesAgenda({ searchParams }: { searchParams: Promise<{ v?: string; d?: string; rep?: string; st?: string }> }) {
  const { supabase } = await requireSales();
  const sp = await searchParams;
  const view = ["dia", "semana", "mes"].includes(sp.v ?? "") ? sp.v! : "dia";
  const today = todayAsuncion();
  const d = /^\d{4}-\d{2}-\d{2}$/.test(sp.d ?? "") ? sp.d! : today;
  const rep = sp.rep ?? "";
  const st = ["scheduled", "done", "not_done", "canceled"].includes(sp.st ?? "") ? sp.st! : "";
  const [from, to] = range(view, d);
  let q = supabase.from("sales_visits").select("*").gte("scheduled_at", `${from}T00:00:00-03:00`).lte("scheduled_at", `${to}T23:59:59-03:00`).order("scheduled_at").limit(1000);
  if (rep) q = q.eq("rep_id", rep);
  if (st) q = q.eq("status", st);
  const [{ data, error }, { data: repRows }, { count: deletedCount }] = await Promise.all([
    q,
    supabase.from("sales_reps").select("id, name, active").order("name"),
    // Migração 29: visitas excluídas (sem a migração, a contagem só fica vazia)
    supabase.from("sales_visits").select("id", { count: "exact", head: true }).not("deleted_at", "is", null),
  ]);
  const visits = ((data ?? []) as SalesVisit[]).filter(isAlive);
  const reps = (repRows ?? []) as Pick<SalesRep, "id" | "name" | "active">[];
  const repName = new Map(reps.map((r) => [r.id, r.name]));
  const now = Date.now();
  const isOverdue = (v: SalesVisit) => v.status === "scheduled" && new Date(v.scheduled_at).getTime() < now - 2 * 3600e3;
  const byDay = new Map<string, SalesVisit[]>();
  for (const v of visits) {
    const k = asuncionParts(v.scheduled_at).date;
    byDay.set(k, [...(byDay.get(k) ?? []), v]);
  }
  const step = view === "mes" ? 30 : view === "semana" ? 7 : 1;
  const prev = view === "mes" ? `${new Date(Date.parse(`${from}T12:00:00Z`) - 864e5).toISOString().slice(0, 7)}-01` : addDays(d, -step);
  const next = view === "mes" ? addDays(to, 1) : addDays(d, step);
  const href = (o: Record<string, string>) => {
    const p = new URLSearchParams({ v: view, d, ...(rep ? { rep } : {}), ...(st ? { st } : {}), ...o });
    for (const [k, val] of [...p.entries()]) if (!val) p.delete(k);
    return `/comercial?${p.toString()}`;
  };
  const title = view === "dia" ? fmtDayLong(`${d}T12:00:00-03:00`, "pt") : view === "semana" ? `Semana de ${from.slice(8)}/${from.slice(5, 7)} a ${to.slice(8)}/${to.slice(5, 7)}` : new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${from}T12:00:00Z`)).replace(/^./, (c) => c.toUpperCase());
  const done = visits.filter((v) => v.status === "done").length;
  return (
    <AdminPage
      title="Agenda comercial"
      subtitle="Visitas dos vendedores da Araújo Tech."
      actions={
        <div className="flex flex-wrap gap-2 self-start">
          <Link href="/comercial/visita/nova" className="inline-flex h-11 items-center gap-2 rounded-lg bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-dark" data-testid="new-visit">
            <Plus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            Nova visita
          </Link>
          <Link href={`/comercial/visita/extra${rep ? `?rep=${rep}` : ""}`} className="inline-flex h-11 items-center gap-2 rounded-lg border border-mist-200 bg-white px-4 text-sm font-semibold text-graphite hover:border-graphite-500" data-testid="new-extra">
            <ClipboardPlus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            Visita extra
          </Link>
        </div>
      }
    >
      {error && <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Este módulo precisa da migração 24 no Supabase.</p>}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-mist-200/70 p-1 lg:inline-grid">
          {[["dia", "Dia"], ["semana", "Semana"], ["mes", "Mês"]].map(([k, l]) => (
            <Link key={k} href={href({ v: k })} className={clsx("flex min-h-[40px] items-center justify-center rounded-lg px-4 text-sm font-semibold", view === k ? "bg-white shadow-[0_1px_2px_rgba(16,24,40,.08)]" : "text-graphite-600")}>{l}</Link>
          ))}
        </div>
        <form className="grid grid-cols-2 gap-2 sm:flex" data-testid="agenda-filters">
          <input type="hidden" name="v" value={view} />
          <input type="hidden" name="d" value={d} />
          <select name="rep" defaultValue={rep} className="h-11 rounded-lg border border-mist-200 bg-white px-3 text-sm">
            <option value="">Todos os vendedores</option>
            {reps.map((r) => <option key={r.id} value={r.id}>{r.name}{r.active ? "" : " (inativo)"}</option>)}
          </select>
          <select name="st" defaultValue={st} className="h-11 rounded-lg border border-mist-200 bg-white px-3 text-sm">
            <option value="">Todas as situações</option>
            <option value="scheduled">Agendadas</option>
            <option value="done">Realizadas</option>
            <option value="not_done">Não realizadas</option>
            <option value="canceled">Canceladas</option>
          </select>
          <button className="col-span-2 h-11 rounded-lg bg-graphite px-4 text-sm font-semibold text-white sm:col-span-1">Filtrar</button>
        </form>
      </div>
      <div className="flex items-center justify-between gap-2">
        <Link href={href({ d: prev })} className="flex h-10 w-10 items-center justify-center rounded-lg border border-mist-200 bg-white" aria-label="Anterior"><ChevronLeft className="h-4 w-4" /></Link>
        <div className="text-center">
          <p className="font-semibold" data-testid="agenda-title">{title}</p>
          {d !== today && <Link href={href({ d: today })} className="text-xs font-medium text-brand">Voltar para hoje</Link>}
        </div>
        <Link href={href({ d: next })} className="flex h-10 w-10 items-center justify-center rounded-lg border border-mist-200 bg-white" aria-label="Próximo"><ChevronRight className="h-4 w-4" /></Link>
      </div>
      <section className="grid grid-cols-3 gap-3">
        <Stat label="Atividades" value={visits.length} />
        <Stat label="Realizadas" value={done} />
        <Stat label="Atrasadas" value={visits.filter(isOverdue).length} tone={visits.some(isOverdue) ? "warn" : undefined} />
      </section>
      {visits.length === 0 ? (
        <p className="rounded-xl border border-dashed border-mist-200 bg-white px-6 py-12 text-center text-graphite-600">Nenhuma atividade neste período.</p>
      ) : (
        <div className="space-y-5" data-testid="agenda-list">
          {[...byDay.entries()].map(([day, list]) => (
            <section key={day} className="space-y-2">
              {view !== "dia" && <h2 className="text-sm font-semibold text-graphite-600">{fmtDayLong(`${day}T12:00:00-03:00`, "pt")}</h2>}
              {list.map((v) => <AdminVisitRow key={v.id} v={v} rep={repName.get(v.rep_id)} overdue={isOverdue(v)} />)}
            </section>
          ))}
        </div>
      )}
      {(deletedCount ?? 0) > 0 && (
        <Link href="/comercial/excluidas" className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-medium text-graphite-600 underline" data-testid="deleted-link">
          <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Visitas excluídas ({deletedCount})
        </Link>
      )}
    </AdminPage>
  );
}
