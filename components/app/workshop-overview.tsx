import Link from "@/components/app/app-link";
import { AlertCircle, CalendarDays, CalendarPlus, FilePlus2, UserPlus, CheckCircle2, ChevronRight, ClipboardList, FileClock, PackageCheck, Wallet, Wrench, type LucideIcon } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ButtonLink } from "@/components/ui/button";
import { addDays, localDay, shopMoney, shopVehicleLabel, workshopTz, zonedToUtc, type Workshop } from "@/lib/workshop";
import type { getDictionary } from "@/lib/i18n/server";

type D = Awaited<ReturnType<typeof getDictionary>>["t"]["app"]["dashboard"]["overview"];
type Row = { id: string; number: number; status: string; quote_status?: string | null; clients: { name: string } | null; shop_vehicles: { make: string; model: string; year: number | null; plate: string | null } | null };

/** Painel da oficina: números do dia e o que precisa de atenção (a partir das OS, agenda e cobranças). */
export async function WorkshopOverview({ supabase, ws, isOwner, canWrite, d, actions, locale }: { supabase: SupabaseClient; ws: Workshop; isOwner: boolean; canWrite: boolean; d: D; actions: { newOrder: string; newClient: string; schedule: string }; locale: "pt" | "es" }) {
  const tz = workshopTz(ws.country);
  const today = localDay(new Date(), tz);
  const [{ data: open }, { count: todayCount }, rec] = await Promise.all([
    supabase
      .from("service_orders")
      .select("id, number, status, quote_status, clients(name), shop_vehicles(make, model, year, plate)")
      .eq("workshop_id", ws.id)
      .in("status", ["open", "in_progress", "waiting_parts", "ready"])
      .order("opened_at", { ascending: false })
      .limit(200),
    supabase
      .from("appointments")
      .select("id", { count: "exact", head: true })
      .eq("workshop_id", ws.id)
      .neq("status", "canceled")
      .gte("starts_at", zonedToUtc(today, "00:00", tz).toISOString())
      .lt("starts_at", zonedToUtc(addDays(today, 1), "00:00", tz).toISOString()),
    isOwner ? supabase.rpc("workshop_receivables", { p_workshop: ws.id }) : Promise.resolve({ data: null, error: null }),
  ]);
  const rows = (open ?? []) as unknown as Row[];
  const ready = rows.filter((r) => r.status === "ready");
  const waitingQuotes = rows.filter((r) => r.quote_status === "pending").length;
  const receivable = !rec.error && Array.isArray(rec.data) ? (rec.data as { balance: number }[]).reduce((a, r) => a + Number(r.balance), 0) : null;

  const tag = (r: Row) =>
    r.status === "ready" ? "ready" : r.quote_status === "approved" && r.status === "open" ? "approved" : r.quote_status === "rejected" ? "rejected" : r.status === "waiting_parts" ? "waiting" : null;
  const order = { approved: 0, ready: 1, rejected: 2, waiting: 3 } as Record<string, number>;
  const attention = rows
    .map((r) => ({ r, k: tag(r) }))
    .filter((x): x is { r: Row; k: string } => x.k !== null)
    .sort((a, b) => order[a.k] - order[b.k])
    .slice(0, 6);
  const tagStyle: Record<string, string> = {
    approved: "bg-emerald-50 text-emerald-800",
    ready: "bg-brand-soft text-brand-dark",
    rejected: "bg-red-50 text-red-700",
    waiting: "bg-amber-50 text-amber-800",
  };

  const kpis: { label: string; value: string; Icon: LucideIcon; href: string; tone?: string; id: string }[] = [
    { id: "open", label: d.kpiOpen, value: String(rows.length), Icon: ClipboardList, href: "/oficina/os" },
    { id: "today", label: d.kpiToday, value: String(todayCount ?? 0), Icon: CalendarDays, href: "/oficina/agenda" },
    { id: "quotes", label: d.kpiQuotes, value: String(waitingQuotes), Icon: FileClock, href: "/oficina/os" },
    receivable !== null
      ? { id: "receivable", label: d.kpiReceivable, value: shopMoney(receivable, ws.currency, locale), Icon: Wallet, href: "/oficina", tone: receivable > 0 ? "text-red-700" : undefined }
      : { id: "ready", label: d.kpiReady, value: String(ready.length), Icon: PackageCheck, href: "/oficina/os" },
  ];

  return (
    <section className="space-y-4" data-testid="workshop-overview">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{d.title}</h2>
        <Link href="/oficina" className="tap inline-flex items-center gap-1 text-sm font-medium text-brand hover:text-brand-dark">
          <Wrench className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          {d.shop}
        </Link>
      </div>
      {canWrite && (
        <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap" data-testid="quick-actions">
          <ButtonLink href="/oficina/os/nova" size="sm" className="h-auto min-h-[44px] flex-col gap-1 py-2 text-xs sm:flex-row sm:text-sm"><FilePlus2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />{actions.newOrder}</ButtonLink>
          <ButtonLink href="/oficina/clientes/novo" size="sm" variant="secondary" className="h-auto min-h-[44px] flex-col gap-1 py-2 text-xs sm:flex-row sm:text-sm"><UserPlus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />{actions.newClient}</ButtonLink>
          <ButtonLink href="/oficina/agenda" size="sm" variant="ghost" className="h-auto min-h-[44px] flex-col gap-1 border border-mist-200 bg-white py-2 text-xs sm:flex-row sm:text-sm"><CalendarPlus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />{actions.schedule}</ButtonLink>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map(({ id, label, value, Icon, href, tone }) => (
          <Link key={id} href={href} className="group rounded-xl border border-mist-200 bg-white p-4 transition-colors hover:border-graphite-500 sm:p-5" data-testid={`kpi-${id}`}>
            <span className="flex items-center justify-between">
              <span className="text-[13px] font-medium text-graphite-600">{label}</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-soft">
                <Icon className="h-4 w-4 text-brand" strokeWidth={1.75} aria-hidden="true" />
              </span>
            </span>
            <span className={`mt-2 block truncate font-mono text-2xl font-semibold ${tone ?? "text-graphite"}`}>{value}</span>
          </Link>
        ))}
      </div>
      <div className="rounded-xl border border-mist-200 bg-white" data-testid="attention">
        <h3 className="flex items-center gap-2 border-b border-mist-200 px-5 py-3.5 font-semibold">
          <AlertCircle className="h-4 w-4 text-brand" strokeWidth={1.75} aria-hidden="true" />
          {d.attention}
        </h3>
        {attention.length === 0 ? (
          <p className="flex items-center gap-2 px-5 py-5 text-sm text-graphite-600">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" strokeWidth={1.75} aria-hidden="true" />
            {d.allGood}
          </p>
        ) : (
          <ul className="divide-y divide-mist-200">
            {attention.map(({ r, k }) => (
              <li key={r.id}>
                <Link href={`/oficina/os/${r.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-mist/50" data-testid="attention-row" data-kind={k}>
                  <span className="w-10 shrink-0 font-mono text-xs text-graphite-500">#{r.number}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{r.clients?.name}</span>
                    <span className="block truncate text-xs text-graphite-500">{r.shop_vehicles ? shopVehicleLabel(r.shop_vehicles) : ""}</span>
                  </span>
                  <span className={`hidden shrink-0 rounded-full px-2.5 py-1 text-xs font-medium sm:inline ${tagStyle[k]}`}>{d.tags[k]}</span>
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-full sm:hidden ${k === "approved" ? "bg-emerald-500" : k === "ready" ? "bg-brand" : k === "rejected" ? "bg-red-500" : "bg-amber-500"}`} aria-label={d.tags[k]} />
                  <ChevronRight className="h-4 w-4 shrink-0 text-graphite-500" strokeWidth={1.75} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
