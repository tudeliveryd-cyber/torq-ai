import Link from "@/components/app/app-link";
import { CalendarPlus, FilePlus2, UserPlus } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { getDictionary } from "@/lib/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { addDays, getMyWorkshop, localDay, monthRange, shopMoney, shopTime, shopVehicleLabel, workshopTz, zonedToUtc } from "@/lib/workshop";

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
        <div className="flex flex-wrap gap-2">
          <ButtonLink href="/oficina/os/nova" size="sm"><FilePlus2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />{w.home.newOrder}</ButtonLink>
          <ButtonLink href="/oficina/clientes/novo" size="sm" variant="secondary"><UserPlus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />{w.home.newClient}</ButtonLink>
          <ButtonLink href="/oficina/agenda" size="sm" variant="ghost" className="border border-mist-200 bg-white"><CalendarPlus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />{w.home.schedule}</ButtonLink>
        </div>
      )}

      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl border border-mist-200 bg-white p-5">
            <dt className="eyebrow text-[11px] text-graphite-500">{s.label}</dt>
            <dd className="mt-2 font-mono text-2xl">{s.value}</dd>
          </div>
        ))}
      </dl>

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
                    <span className="w-12 font-mono">{shopTime(a.starts_at, locale, tz)}</span>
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
                      <span className="w-16 font-mono">#{o.number}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{c?.name}</span>
                        <span className="block truncate text-graphite-500">{v && shopVehicleLabel(v)}</span>
                      </span>
                      <span className="text-right">
                        <span className="block font-mono">{shopMoney(Number(o.total), ws.currency, locale)}</span>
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
