import clsx from "clsx";
import type { ReactNode } from "react";
import { AlertTriangle, Check, ClipboardList, ChevronLeft, ChevronRight, MapPin, MessageCircle, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import Link from "@/components/app/app-link";
import { AdminPage, Badge, Stat } from "@/components/admin/ui";
import { AdminVisitRow } from "@/components/admin/sales-visit-row";
import { OwnerTaskForm } from "@/components/admin/sales-owner-form";
import { CustomRequestForm } from "@/components/sales/custom-request-form";
import { requireSales } from "@/lib/sales-auth";
import { asuncionParts, billingStatus, dueDateOf, isAlive, todayAsuncion, type SalesClient, type SalesVisit } from "@/lib/sales";
import { fmtDayLong, fmtGs } from "@/lib/sales-labels";
import { waLink } from "@/lib/whatsapp";
import { deleteOwnerTask, restoreOwnerTask, toggleOwnerTask } from "@/app/actions/sales-owner";


/* Minha agenda: os compromissos pessoais de quem entra no Painel (migração 34)
   e, no mesmo calendário, o que já está marcado no Comercial: visitas, instalações, vencimentos e fim de teste. */

interface OwnerTask {
  id: string; kind: string; title: string; starts_at: string; all_day: boolean; contact_name: string | null; contact_phone: string | null;
  address: string | null; notes: string | null; done_at: string | null; deleted_at: string | null;
}
const TASK_KIND: Record<string, string> = { meeting: "Reunião", call: "Ligação", visit: "Visita", task: "Tarefa", reminder: "Lembrete" };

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
const monthsBetween = (from: string, to: string) => {
  const out: string[] = [];
  const cur = new Date(`${from.slice(0, 7)}-01T12:00:00Z`);
  while (cur.toISOString().slice(0, 7) <= to.slice(0, 7)) { out.push(`${cur.toISOString().slice(0, 7)}-01`); cur.setUTCMonth(cur.getUTCMonth() + 1); }
  return out;
};

type Item = { key: string; date: string; sort: string; node: ReactNode };

export async function OwnerAgenda({ sp, base }: { sp: { v?: string; d?: string; f?: string }; base: string }) {
  const { supabase } = await requireSales(base);
  const view = ["dia", "semana", "mes"].includes(sp.v ?? "") ? sp.v! : "dia";
  const only = sp.f === "meus";
  const today = todayAsuncion();
  const d = /^\d{4}-\d{2}-\d{2}$/.test(sp.d ?? "") ? sp.d! : today;
  const [from, to] = range(view, d);
  const lo = `${from}T00:00:00-03:00`, hi = `${to}T23:59:59-03:00`;

  const [tasksQ, lateQ, delQ, visitsQ, repsQ, clientsQ, paysQ, prodQ] = await Promise.all([
    supabase.from("sales_owner_tasks").select("*").is("deleted_at", null).gte("starts_at", lo).lte("starts_at", hi).order("starts_at").limit(1000),
    supabase.from("sales_owner_tasks").select("*").is("deleted_at", null).is("done_at", null).lt("starts_at", `${today}T00:00:00-03:00`).order("starts_at").limit(100),
    supabase.from("sales_owner_tasks").select("*").not("deleted_at", "is", null).gte("deleted_at", new Date(Date.now() - 7 * 864e5).toISOString()).order("deleted_at", { ascending: false }).limit(20),
    only ? Promise.resolve({ data: [] }) : supabase.from("sales_visits").select("*").gte("scheduled_at", lo).lte("scheduled_at", hi).neq("status", "canceled").order("scheduled_at").limit(1000),
    supabase.from("sales_reps").select("id, name"),
    supabase.from("sales_clients").select("*").eq("status", "active").limit(2000),
    supabase.from("sales_client_payments").select("client_id, period").limit(20000),
    supabase.from("sales_products").select("id, name"),
  ]);
  const needsMigration = !!tasksQ.error;
  // Migração 35: pedidos de sistema personalizado feitos a partir de cada compromisso
  const taskIds = [...((tasksQ.data ?? []) as { id: string }[]), ...((lateQ.data ?? []) as { id: string }[])].map((t) => t.id);
  const { data: reqRows } = taskIds.length ? await supabase.from("sales_custom_requests").select("task_id").in("task_id", taskIds).is("deleted_at", null) : { data: [] };
  const reqCount = new Map<string, number>();
  for (const r of (reqRows ?? []) as { task_id: string }[]) reqCount.set(r.task_id, (reqCount.get(r.task_id) ?? 0) + 1);
  const tasks = (tasksQ.data ?? []) as OwnerTask[];
  const lateTasks = (lateQ.data ?? []) as OwnerTask[];
  const deleted = (delQ.data ?? []) as OwnerTask[];
  const visits = ((visitsQ.data ?? []) as SalesVisit[]).filter(isAlive);
  const repName = new Map(((repsQ.data ?? []) as { id: string; name: string }[]).map((r) => [r.id, r.name]));
  const prodName = new Map(((prodQ.data ?? []) as { id: string; name: string }[]).map((r) => [r.id, r.name]));
  const clients = (clientsQ.data ?? []) as SalesClient[];
  const paid = new Map<string, Set<string>>();
  for (const p of (paysQ.data ?? []) as { client_id: string; period: string }[]) (paid.get(p.client_id) ?? paid.set(p.client_id, new Set()).get(p.client_id)!).add(String(p.period).slice(0, 10));

  const now = Date.now();
  const visitLate = (v: SalesVisit) => v.status === "scheduled" && new Date(v.scheduled_at).getTime() < now - 2 * 3600e3;

  // Vencimentos em aberto dentro do período (e quem já está atrasado)
  const dues: { c: SalesClient; due: string; days: number }[] = [];
  const lateClients: { c: SalesClient; days: number }[] = [];
  const trials: SalesClient[] = [];
  for (const c of clients) {
    if (c.trial_until) { if (c.trial_until >= from && c.trial_until <= to) trials.push(c); continue; }
    const st = billingStatus(c, paid.get(c.id) ?? new Set(), today);
    if (st.days < 0) lateClients.push({ c, days: st.days });
    if (only) continue;
    const seen = new Set<string>();
    if (st.due >= from && st.due <= to) { dues.push({ c, due: st.due, days: st.days }); seen.add(st.due); }
    for (const p of monthsBetween(from, to)) {
      if (p <= st.period || paid.get(c.id)?.has(p)) continue;
      const due = dueDateOf(p, c.due_day);
      if (due >= from && due <= to && !seen.has(due)) dues.push({ c, due, days: Math.round((Date.parse(due) - Date.parse(today)) / 864e5) });
    }
  }

  const items: Item[] = [];
  for (const t of tasks) {
    const { date, time } = asuncionParts(t.starts_at);
    items.push({ key: `t${t.id}`, date, sort: t.all_day ? "00:00a" : `${time}a`, node: <TaskRow t={t} today={today} reqs={reqCount.get(t.id) ?? 0} /> });
  }
  for (const v of visits) {
    const { date, time } = asuncionParts(v.scheduled_at);
    items.push({ key: `v${v.id}`, date, sort: `${time}b`, node: <AdminVisitRow v={v} rep={repName.get(v.rep_id)} overdue={visitLate(v)} /> });
  }
  for (const x of dues) {
    items.push({
      key: `d${x.c.id}${x.due}`, date: x.due, sort: "00:00c",
      node: (
        <Line href="/comercial/clientes" tone={x.days < 0 ? "bad" : "ok"} testId="owner-due" left="Dia">
          <p className="truncate font-semibold">Vence: {x.c.business_name}</p>
          <p className="truncate text-sm text-graphite-600">{[prodName.get(x.c.product_id ?? ""), fmtGs(Number(x.c.amount)), x.c.contact_name].filter(Boolean).join(" · ")}</p>
          <Badge tone={x.days < 0 ? "bad" : x.days === 0 ? "warn" : "neutral"}>{x.days < 0 ? `Atrasado ${-x.days} dia(s)` : x.days === 0 ? "Vence hoje" : "Mensalidade"}</Badge>
        </Line>
      ),
    });
  }
  for (const c of trials) {
    items.push({
      key: `tr${c.id}`, date: c.trial_until!, sort: "00:00d",
      node: (
        <Line href="/comercial/clientes" tone="brand" testId="owner-trial" left="Dia">
          <p className="truncate font-semibold">Fim do teste: {c.business_name}</p>
          <p className="truncate text-sm text-graphite-600">{[prodName.get(c.product_id ?? ""), c.contact_name].filter(Boolean).join(" · ") || "Combinar o valor e terminar o teste"}</p>
        </Line>
      ),
    });
  }
  items.sort((a, b) => (a.date + a.sort).localeCompare(b.date + b.sort));
  const byDay = new Map<string, Item[]>();
  for (const it of items) byDay.set(it.date, [...(byDay.get(it.date) ?? []), it]);

  const step = view === "mes" ? 30 : view === "semana" ? 7 : 1;
  const prev = view === "mes" ? `${new Date(Date.parse(`${from}T12:00:00Z`) - 864e5).toISOString().slice(0, 7)}-01` : addDays(d, -step);
  const next = view === "mes" ? addDays(to, 1) : addDays(d, step);
  const href = (o: Record<string, string>) => {
    const p = new URLSearchParams({ v: view, d, ...(only ? { f: "meus" } : {}), ...o });
    for (const [k, val] of [...p.entries()]) if (!val || (k === "v" && val === "dia") || (k === "d" && val === today)) p.delete(k);
    const s = p.toString();
    return `${base}${s ? `?${s}` : ""}`;
  };
  const title = view === "dia" ? fmtDayLong(`${d}T12:00:00-03:00`, "pt") : view === "semana" ? `Semana de ${from.slice(8)}/${from.slice(5, 7)} a ${to.slice(8)}/${to.slice(5, 7)}` : new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${from}T12:00:00Z`)).replace(/^./, (c) => c.toUpperCase());
  const lateVisits = only ? 0 : visits.filter(visitLate).length;
  const attention = lateTasks.length + lateClients.length;

  return (
    <AdminPage title="Minha agenda" subtitle="Seus compromissos e tudo que está marcado no Comercial, num lugar só.">
      {needsMigration && <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" data-testid="owner-migration">Para anotar seus compromissos, falta rodar a migração 34 no Supabase. O resto da agenda já funciona.{tasksQ.error?.code ? <span className="mt-1 block text-xs opacity-70">Código: {tasksQ.error.code}</span> : null}</p>}

      {!needsMigration && (
        <details className="group rounded-xl border border-mist-200 bg-white" data-testid="owner-new">
          <summary className="flex min-h-[52px] cursor-pointer list-none items-center gap-2 px-4 font-semibold text-brand [&::-webkit-details-marker]:hidden">
            <Plus className="h-5 w-5" strokeWidth={2} aria-hidden="true" /> Novo compromisso
          </summary>
          <div className="border-t border-mist-200 p-4 sm:p-6">
            <OwnerTaskForm d={{ date: d }} />
          </div>
        </details>
      )}

      {attention > 0 && (
        <section className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/60 p-4" data-testid="owner-attention">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-amber-900"><AlertTriangle className="h-4 w-4" aria-hidden="true" /> Precisa de atenção</h2>
          {lateClients.length > 0 && (
            <Link href="/comercial/clientes" className="block text-sm text-amber-900 underline" data-testid="owner-late-clients">
              {lateClients.length} cliente(s) com mensalidade atrasada: {lateClients.slice(0, 4).map((x) => x.c.business_name).join(", ")}{lateClients.length > 4 ? "…" : ""}
            </Link>
          )}
          {lateTasks.map((t) => <TaskRow key={t.id} t={t} today={today} reqs={reqCount.get(t.id) ?? 0} showDate />)}
        </section>
      )}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-mist-200/70 p-1 lg:inline-grid">
          {[["dia", "Dia"], ["semana", "Semana"], ["mes", "Mês"]].map(([k, l]) => (
            <Link key={k} href={href({ v: k })} className={clsx("flex min-h-[40px] items-center justify-center rounded-lg px-4 text-sm font-semibold", view === k ? "bg-white shadow-[0_1px_2px_rgba(16,24,40,.08)]" : "text-graphite-600")}>{l}</Link>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-mist-200/70 p-1 lg:inline-grid" data-testid="owner-filter">
          <Link href={href({ f: "" })} className={clsx("flex min-h-[40px] items-center justify-center rounded-lg px-4 text-sm font-semibold", !only ? "bg-white shadow-[0_1px_2px_rgba(16,24,40,.08)]" : "text-graphite-600")}>Tudo</Link>
          <Link href={href({ f: "meus" })} className={clsx("flex min-h-[40px] items-center justify-center rounded-lg px-4 text-sm font-semibold", only ? "bg-white shadow-[0_1px_2px_rgba(16,24,40,.08)]" : "text-graphite-600")}>Só os meus</Link>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <Link href={href({ d: prev })} className="flex h-10 w-10 items-center justify-center rounded-lg border border-mist-200 bg-white" aria-label="Anterior"><ChevronLeft className="h-4 w-4" /></Link>
        <div className="text-center">
          <p className="font-semibold" data-testid="owner-title-range">{title}</p>
          {d !== today && <Link href={href({ d: today })} className="text-xs font-medium text-brand">Voltar para hoje</Link>}
        </div>
        <Link href={href({ d: next })} className="flex h-10 w-10 items-center justify-center rounded-lg border border-mist-200 bg-white" aria-label="Próximo"><ChevronRight className="h-4 w-4" /></Link>
      </div>

      <section className="grid grid-cols-3 gap-3" data-testid="owner-stats">
        <Stat label="Meus" value={tasks.length} hint={`${tasks.filter((t) => t.done_at).length} feito(s)`} />
        <Stat label="Vendedores" value={visits.length} hint={lateVisits ? `${lateVisits} atrasada(s)` : `${visits.filter((v) => v.kind === "install").length} instalação(ões)`} tone={lateVisits ? "warn" : undefined} />
        <Stat label="Vencimentos" value={dues.length} hint={dues.length ? fmtGs(dues.reduce((s, x) => s + Number(x.c.amount), 0)) : undefined} />
      </section>

      {items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-mist-200 bg-white px-6 py-12 text-center text-graphite-600">Nada marcado neste período.</p>
      ) : (
        <div className="space-y-5" data-testid="owner-list">
          {[...byDay.entries()].map(([day, list]) => (
            <section key={day} className="space-y-2">
              {view !== "dia" && <h2 className={clsx("text-sm font-semibold", day === today ? "text-brand" : "text-graphite-600")}>{day === today ? "Hoje · " : ""}{fmtDayLong(`${day}T12:00:00-03:00`, "pt")}</h2>}
              {list.map((it) => <div key={it.key}>{it.node}</div>)}
            </section>
          ))}
        </div>
      )}

      {deleted.length > 0 && (
        <details className="rounded-xl border border-mist-200 bg-white" data-testid="owner-deleted">
          <summary className="flex min-h-[48px] cursor-pointer list-none items-center gap-2 px-4 text-sm font-medium text-graphite-600 [&::-webkit-details-marker]:hidden">
            <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Excluídos nos últimos 7 dias ({deleted.length})
          </summary>
          <div className="space-y-2 border-t border-mist-200 p-3">
            {deleted.map((t) => (
              <form key={t.id} action={restoreOwnerTask} className="flex items-center justify-between gap-3 rounded-lg bg-mist/50 px-3 py-2">
                <input type="hidden" name="id" value={t.id} />
                <span className="min-w-0 truncate text-sm">{t.title} · {fmtDayLong(t.starts_at, "pt")}</span>
                <button className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-mist-200 bg-white px-3 text-sm font-medium" data-testid="owner-restore">
                  <RotateCcw className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Desfazer
                </button>
              </form>
            ))}
          </div>
        </details>
      )}
    </AdminPage>
  );
}

function Line({ href, tone, left, testId, children }: { href: string; tone: "ok" | "bad" | "brand"; left: string; testId: string; children: ReactNode }) {
  return (
    <Link href={href} className={clsx("flex items-center gap-4 rounded-xl border p-4 hover:border-graphite-500", tone === "bad" ? "border-red-300 bg-red-50/40" : tone === "brand" ? "border-brand/30 bg-brand-soft/40" : "border-sky-300/60 bg-sky-50/50")} data-testid={testId}>
      <div className="w-16 shrink-0 text-center text-[13px] font-semibold text-graphite-500">{left}</div>
      <div className="min-w-0 flex-1 space-y-1">{children}</div>
    </Link>
  );
}

function TaskRow({ t, today, showDate, reqs = 0 }: { t: OwnerTask; today: string; showDate?: boolean; reqs?: number }) {
  const { date, time } = asuncionParts(t.starts_at);
  const done = !!t.done_at;
  const late = !done && (date < today || (!t.all_day && new Date(t.starts_at).getTime() < Date.now() - 2 * 3600e3));
  const maps = t.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(t.address)}` : null;
  const btn = "inline-flex h-9 items-center gap-1.5 rounded-lg border border-mist-200 bg-white px-3 text-sm font-medium text-graphite";
  return (
    <div className={clsx("rounded-xl border bg-white p-4", late ? "border-red-300" : done ? "border-mist-200 opacity-70" : "border-violet-300/70")} data-testid="owner-task">
      <div className="flex items-start gap-4">
        <div className="w-16 shrink-0 text-center">
          <p className={clsx("text-[17px] font-semibold tabular-nums", late && "text-red-700")}>{t.all_day ? "Dia" : time}</p>
          {showDate && <p className="text-[11px] text-graphite-500">{date.slice(8)}/{date.slice(5, 7)}</p>}
        </div>
        <div className="min-w-0 flex-1">
          <p className={clsx("font-semibold", done && "line-through")}>{t.title}</p>
          <p className="truncate text-sm text-graphite-600">{[TASK_KIND[t.kind] ?? "Compromisso", t.contact_name].filter(Boolean).join(" · ")}</p>
          {t.notes && <p className="mt-1 line-clamp-3 whitespace-pre-line text-sm text-graphite-600">{t.notes}</p>}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <Badge tone="brand">Meu</Badge>
          {done ? <Badge tone="ok">Feito</Badge> : late ? <Badge tone="warn">Atrasado</Badge> : null}
          {reqs > 0 && <Link href="/comercial/personalizados"><Badge tone="brand">{reqs} personalizado{reqs > 1 ? "s" : ""}</Badge></Link>}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2 pl-20 max-sm:pl-0">
        <form action={toggleOwnerTask}>
          <input type="hidden" name="id" value={t.id} />
          <input type="hidden" name="done" value={done ? "0" : "1"} />
          <button className={clsx(btn, !done && "border-emerald-600/40 text-emerald-800")} data-testid="owner-toggle">
            {done ? <RotateCcw className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> : <Check className="h-4 w-4" strokeWidth={2} aria-hidden="true" />}
            {done ? "Reabrir" : "Feito"}
          </button>
        </form>
        {t.contact_phone && (
          <a href={waLink("", t.contact_phone, "PY")} target="_blank" rel="noopener noreferrer" className={btn}>
            <MessageCircle className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> WhatsApp
          </a>
        )}
        {maps && (
          <a href={maps} target="_blank" rel="noopener noreferrer" className={btn}>
            <MapPin className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Mapa
          </a>
        )}
        <details className="w-full [&:not([open])]:w-auto">
          <summary className={clsx(btn, "cursor-pointer list-none [&::-webkit-details-marker]:hidden")} data-testid="owner-custom">
            <ClipboardList className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Sistema personalizado
          </summary>
          <div className="mt-3 rounded-lg border border-mist-200 p-3">
            <p className="mb-3 text-sm text-graphite-600">Descreva o sistema que o cliente quer e anexe fotos. Vai para a aba Personalizados, para fazer o orçamento.</p>
            <CustomRequestForm hidden={{ task_id: t.id }} defaults={{ business_name: t.contact_name ?? "", contact_name: t.contact_name ?? "", contact_phone: t.contact_phone ?? "" }} />
          </div>
        </details>
        <details className="w-full [&:not([open])]:w-auto">
          <summary className={clsx(btn, "cursor-pointer list-none [&::-webkit-details-marker]:hidden")} data-testid="owner-edit">
            <Pencil className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Editar
          </summary>
          <div className="mt-3 rounded-lg border border-mist-200 p-3">
            <OwnerTaskForm d={{ id: t.id, kind: t.kind, title: t.title, date, time: t.all_day ? "" : time, contact_name: t.contact_name ?? "", contact_phone: t.contact_phone ?? "", address: t.address ?? "", notes: t.notes ?? "" }} />
            <form action={deleteOwnerTask} className="mt-3 border-t border-mist-200 pt-3">
              <input type="hidden" name="id" value={t.id} />
              <button className={clsx(btn, "border-red-200 text-red-700")} data-testid="owner-delete">
                <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Excluir (dá para desfazer)
              </button>
            </form>
          </div>
        </details>
      </div>
    </div>
  );
}
