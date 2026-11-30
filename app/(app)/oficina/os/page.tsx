import Link from "@/components/app/app-link";
import clsx from "clsx";
import { Plus, Search } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { getDictionary } from "@/lib/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getMyWorkshop, shopDate, shopMoney, shopVehicleLabel, workshopTz } from "@/lib/workshop";
import { cleanQuery, clientSearchFilters, PAGE_SIZE, pageFrom } from "@/lib/workshop-search";
import { Pager } from "@/components/workshop/pager";
import { Input } from "@/components/ui/field";

const ACTIVE = ["open", "in_progress", "waiting_parts", "ready"];
const STATUSES = ["open", "in_progress", "waiting_parts", "ready", "delivered", "canceled"];

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ s?: string; q?: string; p?: string }> }) {
  const [{ t, locale }, mine, sp] = await Promise.all([getDictionary(), getMyWorkshop(), searchParams]);
  if (!mine?.workshop) return null; // o layout mostra o cadastro da oficina
  const ws = mine.workshop;
  const w = t.app.workshop;
  const tz = workshopTz(ws.country);
  const q = cleanQuery(sp.q);
  // Com busca, o padrão é procurar em todas as situações
  const filter = sp.s && (STATUSES.includes(sp.s) || sp.s === "all" || sp.s === "active") ? sp.s : q ? "all" : "active";
  const page = pageFrom(sp.p);
  const supabase = await createClient();

  // Busca por número da OS, nome do cliente ou placa
  let match: string | null = null;
  let noMatch = false;
  if (q) {
    const parts: string[] = [];
    const digits = q.replace(/^#/, "");
    if (/^\d{1,9}$/.test(digits)) parts.push(`number.eq.${Number(digits)}`);
    const f = await clientSearchFilters(supabase, ws.id, q);
    const byClient = () => supabase.from("clients").select("id").eq("workshop_id", ws.id).limit(200);
    let cres = await byClient().or(f.normalized);
    if (cres.error) cres = await byClient().or(f.legacy);
    const clientIds = ((cres.data ?? []) as { id: string }[]).map((c) => c.id);
    if (clientIds.length) parts.push(`client_id.in.(${clientIds.join(",")})`);
    const { data: vs } = await supabase.from("shop_vehicles").select("id").eq("workshop_id", ws.id).ilike("plate", `%${q}%`).limit(200);
    const vehicleIds = ((vs ?? []) as { id: string }[]).map((v) => v.id);
    if (vehicleIds.length) parts.push(`vehicle_id.in.(${vehicleIds.join(",")})`);
    if (parts.length) match = parts.join(",");
    else noMatch = true;
  }

  let query = supabase
    .from("service_orders")
    .select("id, number, status, total, opened_at, clients(name), shop_vehicles(make, model, year, plate)", { count: "exact" })
    .eq("workshop_id", ws.id)
    .order("opened_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (filter === "active") query = query.in("status", ACTIVE);
  else if (filter !== "all") query = query.eq("status", filter);
  if (match) query = query.or(match);
  const { data, count } = noMatch ? { data: [], count: 0 } : await query;
  const orders = data ?? [];
  const total = count ?? orders.length;
  const hrefFor = (n: number, status = filter) =>
    `/oficina/os?${new URLSearchParams({ s: status, ...(q ? { q } : {}), ...(n > 1 ? { p: String(n) } : {}) }).toString()}`;
  const tabs = [
    { k: "active", label: w.orders.filterActive },
    ...STATUSES.map((s) => ({ k: s, label: w.orders.status[s] })),
    { k: "all", label: w.orders.filterAll },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="h-display text-2xl">{w.orders.title}</h1>
        {mine!.canWrite && (
          <ButtonLink href="/oficina/os/nova" size="sm" className="shrink-0 whitespace-nowrap">
            <Plus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            {w.home.newOrder}
          </ButtonLink>
        )}
      </div>
      <form className="relative" role="search" action="/oficina/os">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-graphite-500" strokeWidth={1.75} aria-hidden="true" />
        <Input name="q" defaultValue={sp.q ?? ""} placeholder={w.list.searchOrders} aria-label={w.list.searchOrders} className="h-10 w-full pl-9 sm:w-96" />
      </form>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        {tabs.map((x) => (
          <Link
            key={x.k}
            href={hrefFor(1, x.k)}
            aria-current={filter === x.k ? "true" : undefined}
            className={clsx("shrink-0 rounded-full border px-3 py-1.5 text-sm", filter === x.k ? "border-graphite bg-graphite text-white" : "border-mist-200 bg-white text-graphite-600 hover:border-graphite-500")}
          >
            {x.label}
          </Link>
        ))}
      </div>

      {orders.length === 0 ? (
        <p className="rounded-xl border border-dashed border-mist-300 bg-white px-6 py-12 text-center text-sm text-graphite-600">{q ? w.list.noResults : w.orders.empty}</p>
      ) : (
        <ul className="divide-y divide-mist-200 overflow-hidden rounded-xl border border-mist-200 bg-white">
          {orders.map((o) => {
            const v = o.shop_vehicles as unknown as { make: string; model: string; year: number | null; plate: string | null } | null;
            const c = o.clients as unknown as { name: string } | null;
            return (
              <li key={o.id}>
                <Link href={`/oficina/os/${o.id}`} className="flex items-center gap-4 px-5 py-3.5 text-sm hover:bg-mist">
                  <span className="w-14 tabular-nums font-medium">#{o.number}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{c?.name}</span>
                    <span className="block truncate text-graphite-500">{v && shopVehicleLabel(v)}</span>
                  </span>
                  <span className="hidden w-24 text-graphite-500 sm:block">{shopDate(o.opened_at, locale, tz)}</span>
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
      <Pager page={page} pageSize={PAGE_SIZE} total={total} hrefFor={(n) => hrefFor(n)} labels={w.list} />
    </div>
  );
}
