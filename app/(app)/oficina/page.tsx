import Link from "@/components/app/app-link";
import { BellRing, CalendarPlus, FilePlus2, MessageCircle, UserPlus, Wallet } from "lucide-react";
import { waLink } from "@/lib/whatsapp";
import { SubmitButton } from "@/components/ui/submit-button";
import { returnWhatsapp } from "@/app/actions/workshop";
import { fmt } from "@/lib/i18n/format";
import { getDictionary } from "@/lib/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { addDays, getMyWorkshop, localDay, monthRange, numTag, shopDate, shopMoney, shopTime, shopVehicleLabel, usageUnit, workshopTz, zonedToUtc } from "@/lib/workshop";

export default async function WorkshopHome() {
  const [{ t, locale }, mine] = await Promise.all([getDictionary(), getMyWorkshop()]);
  if (!mine?.workshop) return null; // o layout mostra o cadastro da oficina
  const ws = mine.workshop;
  const w = t.app.workshop;
  const tz = workshopTz(ws.country);
  const today = localDay(new Date(), tz);
  const range = monthRange(today.slice(0, 7), tz);
  const isOwner = mine!.role === "owner";
  const supabase = await createClient();

  const [{ data: appts }, { count: openCount }, delivered, { count: clientCount }, { data: recent }] = await Promise.all([
    supabase
      .from("appointments")
      .select("id, title, starts_at, status, clients(name), shop_vehicles(make, model, year, plate)")
      .eq("workshop_id", ws.id)
      .gte("starts_at", zonedToUtc(today, "00:00", tz).toISOString())
      .lt("starts_at", zonedToUtc(addDays(today, 1), "00:00", tz).toISOString())
      .order("starts_at"),
    supabase.from("service_orders").select("id", { count: "exact", head: true }).eq("workshop_id", ws.id).in("status", ["open", "in_progress", "waiting_parts", "ready"]),
    // Página por página: a API devolve no máximo 1000 linhas por consulta
    // Faturamento: somente para o responsável (funcionário não vê dados financeiros)
    isOwner
      ? fetchAll((a, b) =>
          supabase.from("service_orders").select("total", { count: "exact" }).eq("workshop_id", ws.id).eq("status", "delivered").gte("closed_at", range.from).lt("closed_at", range.to).order("id").range(a, b),
        )
      : Promise.resolve({ rows: [] as { total: number }[], total: 0, complete: true }),
    supabase.from("clients").select("id", { count: "exact", head: true }).eq("workshop_id", ws.id),
    supabase
      .from("service_orders")
      .select("id, number, status, total, opened_at, clients(name), shop_vehicles(make, model, year, plate)")
      .eq("workshop_id", ws.id)
      .order("opened_at", { ascending: false })
      .limit(6),
  ]);
  // Retornos de revisão (migração 21): atrasados até 60 dias ou previstos para os próximos 30.
  // Some da lista quando o veículo já voltou (há uma OS mais nova para ele).
  type Ret = { id: string; number: number; vehicle_id: string; opened_at: string; next_service_date: string; next_service_km: number | null; next_service_notified_at: string | null; clients: { name: string } | null; shop_vehicles: { make: string; model: string; year: number | null; plate: string | null; category: string | null } | null };
  let returns: Ret[] | null = null;
  {
    const { data, error } = await supabase
      .from("service_orders")
      .select("id, number, vehicle_id, opened_at, next_service_date, next_service_km, next_service_notified_at, clients(name), shop_vehicles(make, model, year, plate, category)")
      .eq("workshop_id", ws.id)
      .gte("next_service_date", addDays(today, -60))
      .lte("next_service_date", addDays(today, 30))
      .neq("status", "canceled")
      .order("next_service_date")
      .limit(60);
    if (!error) {
      const rows = (data ?? []) as unknown as Ret[];
      const ids = [...new Set(rows.map((r) => r.vehicle_id))];
      const { data: later } = ids.length
        ? await supabase.from("service_orders").select("vehicle_id, opened_at").eq("workshop_id", ws.id).in("vehicle_id", ids).neq("status", "canceled").order("opened_at", { ascending: false }).limit(1000)
        : { data: [] as { vehicle_id: string; opened_at: string }[] };
      const last = new Map<string, string>();
      for (const l of later ?? []) if (!last.has(l.vehicle_id)) last.set(l.vehicle_id, l.opened_at);
      returns = rows.filter((r) => (last.get(r.vehicle_id) ?? r.opened_at) <= r.opened_at).slice(0, 20);
    }
  }

  // Por receber (migração 22): só o responsável vê valores
  type Rec = { order_id: string; number: number; balance: number; closed_at: string | null; opened_at: string; client_name: string; client_phone: string | null; make: string; model: string; year: number | null; plate: string | null };
  let receivables: Rec[] | null = null;
  if (isOwner) {
    const { data, error } = await supabase.rpc("workshop_receivables", { p_workshop: ws.id });
    if (!error) receivables = (data ?? []) as Rec[];
  }

  // Leitura incompleta: mostra um traço em vez de um faturamento menor que o real
  const revenue = delivered.complete ? delivered.rows.reduce((s, o) => s + Number(o.total), 0) : null;

  const stats = [
    { label: w.home.openOrders, value: String(openCount ?? 0) },
    ...(isOwner ? [{ label: w.home.monthRevenue, value: revenue === null ? "—" : shopMoney(revenue, ws.currency, locale) }] : []),
    { label: w.home.clients, value: String(clientCount ?? 0) },
  ];

  return (
    <div className="space-y-8">
      <h1 className="sr-only">{ws.name}</h1>
      {mine!.canWrite && (
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-mist-200/70 p-1 sm:inline-grid sm:w-auto" data-testid="oficina-actions">
          {[
            { href: "/oficina/os/nova", label: w.home.newOrder, Icon: FilePlus2 },
            { href: "/oficina/clientes/novo", label: w.home.newClient, Icon: UserPlus },
            { href: "/oficina/agenda", label: w.home.schedule, Icon: CalendarPlus },
          ].map(({ href, label, Icon }) => (
            <Link key={href} href={href} className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-white px-2 text-[13px] font-semibold text-graphite shadow-[0_1px_2px_rgba(16,24,40,.08)] active:bg-mist sm:px-4">
              <Icon className="hidden h-4 w-4 shrink-0 text-graphite-500 sm:block" strokeWidth={1.75} aria-hidden="true" />
              <span className="truncate">{label}</span>
            </Link>
          ))}
        </div>
      )}

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {stats.map((s, i) => (
          <div key={s.label} className={`rounded-xl border border-mist-200 bg-white px-4 py-3.5 sm:px-5 sm:py-4 ${stats.length === 3 && i === 2 ? "col-span-2 flex items-center justify-between sm:col-span-1 sm:block" : ""}`}>
            <dt className="text-[12.5px] font-medium leading-snug text-graphite-500">{s.label}</dt>
            <dd className={`break-words text-[clamp(18px,5.2vw,26px)] leading-tight font-semibold tabular-nums tracking-tight ${stats.length === 3 && i === 2 ? "sm:mt-1.5" : "mt-1.5"}`}>{s.value}</dd>
          </div>
        ))}
      </dl>

      {returns && returns.length > 0 && (
        <section className="rounded-xl border border-mist-200 bg-white" data-testid="returns">
          <div className="border-b border-mist-200 px-5 py-4">
            <h2 className="flex items-center gap-2 font-semibold"><BellRing className="h-4 w-4 text-brand" strokeWidth={1.75} aria-hidden="true" />{w.returns.title}</h2>
            <p className="mt-0.5 text-xs text-graphite-500">{w.returns.hint}</p>
          </div>
          {returns.length === 0 ? (
            <p className="px-5 py-6 text-sm text-graphite-600">{w.returns.empty}</p>
          ) : (
            <ul className="divide-y divide-mist-200">
              {returns.map((r) => {
                const ymd = String(r.next_service_date).slice(0, 10);
                const late = ymd < today;
                const day = shopDate(`${ymd}T12:00:00Z`, locale, tz);
                return (
                  <li key={r.id} className="flex flex-col gap-3 px-5 py-3 text-sm sm:flex-row sm:items-center" data-testid="return-row">
                    <Link href={`/oficina/os/${r.id}`} className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{r.clients?.name}</span>
                      <span className="block truncate text-graphite-500">{r.shop_vehicles && shopVehicleLabel(r.shop_vehicles)}</span>
                      <span className={`block text-xs ${late ? "font-medium text-red-700" : "text-graphite-600"}`}>
                        {fmt(late ? w.returns.late : w.returns.due, { date: day })}
                        {r.next_service_km != null && ` ${fmt(w.returns.km, { km: `${r.next_service_km.toLocaleString(numTag(locale))} ${usageUnit(r.shop_vehicles?.category)}` })}`}
                      </span>
                      {r.next_service_notified_at && <span className="block text-xs text-emerald-700">{fmt(w.returns.notified, { date: shopDate(r.next_service_notified_at, locale, tz) })}</span>}
                    </Link>
                    {mine!.canWrite && (
                      <form action={returnWhatsapp.bind(null, r.id)}>
                        <SubmitButton size="sm" variant={r.next_service_notified_at ? "secondary" : "primary"} data-testid="return-whatsapp">
                          <MessageCircle className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                          {w.returns.notify}
                        </SubmitButton>
                      </form>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {receivables && receivables.length > 0 && (
        <section className="rounded-xl border border-mist-200 bg-white" data-testid="receivables">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-mist-200 px-5 py-4">
            <div>
              <h2 className="flex items-center gap-2 font-semibold"><Wallet className="h-4 w-4 text-brand" strokeWidth={1.75} aria-hidden="true" />{w.receivables.title}</h2>
              <p className="mt-0.5 text-xs text-graphite-500">{w.receivables.hint}</p>
            </div>
            {receivables.length > 0 && (
              <p className="tabular-nums text-sm font-semibold text-red-700" data-testid="receivables-total">
                {fmt(w.receivables.total, { total: shopMoney(receivables.reduce((a, r) => a + Number(r.balance), 0), ws.currency, locale) })}
              </p>
            )}
          </div>
          {receivables.length === 0 ? (
            <p className="px-5 py-6 text-sm text-graphite-600">{w.receivables.empty}</p>
          ) : (
            <ul className="divide-y divide-mist-200">
              {receivables.slice(0, 20).map((r) => {
                const vehicle = shopVehicleLabel({ make: r.make, model: r.model, year: r.year, plate: r.plate });
                const balance = shopMoney(Number(r.balance), ws.currency, locale);
                const text = fmt(w.receivables.msg, { client: r.client_name.trim().split(/\s+/)[0], workshop: ws.name, balance, n: r.number, vehicle: [r.make, r.model].join(" ") });
                return (
                  <li key={r.order_id} className="flex flex-col gap-3 px-5 py-3 text-sm sm:flex-row sm:items-center" data-testid="receivable-row">
                    <Link href={`/oficina/os/${r.order_id}`} className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{r.client_name} · #{r.number}</span>
                      <span className="block truncate text-graphite-500">{vehicle}</span>
                      <span className="block text-xs text-graphite-600">{fmt(w.receivables.since, { date: shopDate(r.closed_at ?? r.opened_at, locale, tz) })}</span>
                    </Link>
                    <span className="tabular-nums font-semibold text-red-700">{balance}</span>
                    <a href={waLink(text, r.client_phone, ws.country)} target="_blank" rel="noopener" className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-mist-200 bg-white px-3 text-sm font-medium hover:border-graphite-500" data-testid="receivable-whatsapp">
                      <MessageCircle className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      {w.receivables.charge}
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
          {receivables.length > 20 && <p className="border-t border-mist-200 px-5 py-2 text-xs text-graphite-500">{fmt(w.receivables.more, { shown: 20, total: receivables.length })}</p>}
        </section>
      )}


      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-mist-200 bg-white">
          <h2 className="border-b border-mist-200 px-5 py-4 font-semibold">{w.home.today}</h2>
          {(appts ?? []).length === 0 ? (
            <p className="px-5 py-8 text-sm text-graphite-600">{w.home.noToday}</p>
          ) : (
            <ul className="divide-y divide-mist-200">
              {(appts ?? []).map((a) => {
                const v = a.shop_vehicles as unknown as { make: string; model: string; year: number | null; plate: string | null } | null;
                const c = a.clients as unknown as { name: string } | null;
                return (
                  <li key={a.id} className="flex items-center gap-4 px-5 py-3 text-sm">
                    <span className="w-12 tabular-nums">{shopTime(a.starts_at, locale, tz)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{a.title}</span>
                      <span className="block truncate text-graphite-500">{[c?.name, v && shopVehicleLabel(v)].filter(Boolean).join(" · ")}</span>
                    </span>
                    <span className="text-xs text-graphite-500">{w.agenda.status[a.status]}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-mist-200 bg-white">
          <h2 className="flex items-center justify-between border-b border-mist-200 px-5 py-4 font-semibold">
            {w.orders.title}
            <Link href="/oficina/os" className="tap text-sm font-medium text-brand">{w.orders.filterAll}</Link>
          </h2>
          {(recent ?? []).length === 0 ? (
            <p className="px-5 py-8 text-sm text-graphite-600">{w.orders.empty}</p>
          ) : (
            <ul className="divide-y divide-mist-200">
              {(recent ?? []).map((o) => {
                const v = o.shop_vehicles as unknown as { make: string; model: string; year: number | null; plate: string | null } | null;
                const c = o.clients as unknown as { name: string } | null;
                return (
                  <li key={o.id}>
                    <Link href={`/oficina/os/${o.id}`} className="flex items-center gap-4 px-5 py-3 text-sm hover:bg-mist">
                      <span className="w-16 tabular-nums">#{o.number}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{c?.name}</span>
                        <span className="block truncate text-graphite-500">{v && shopVehicleLabel(v)}</span>
                      </span>
                      <span className="text-right">
                        <span className="block tabular-nums">{shopMoney(Number(o.total), ws.currency, locale)}</span>
                        <span className="block text-xs text-graphite-500">{w.orders.status[o.status]}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
