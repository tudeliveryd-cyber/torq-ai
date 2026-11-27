import Link from "next/link";
import clsx from "clsx";
import { Plus } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { getDictionary } from "@/lib/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getMyWorkshop, shopDate, shopMoney, shopVehicleLabel, workshopTz } from "@/lib/workshop";

const ACTIVE = ["open", "in_progress", "waiting_parts", "ready"];
const STATUSES = ["open", "in_progress", "waiting_parts", "ready", "delivered", "canceled"];

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  const [{ t, locale }, mine, sp] = await Promise.all([getDictionary(), getMyWorkshop(), searchParams]);
  if (!mine?.workshop) return null; // o layout mostra o cadastro da oficina
  const ws = mine.workshop;
  const w = t.app.workshop;
  const tz = workshopTz(ws.country);
  const filter = sp.s && (STATUSES.includes(sp.s) || sp.s === "all") ? sp.s : "active";
  const supabase = await createClient();
  let q = supabase
    .from("service_orders")
    .select("id, number, status, total, opened_at, clients(name), shop_vehicles(make, model, year, plate)")
    .eq("workshop_id", ws.id)
    .order("opened_at", { ascending: false })
    .limit(300);
  if (filter === "active") q = q.in("status", ACTIVE);
  else if (filter !== "all") q = q.eq("status", filter);
  const { data } = await q;
  const orders = data ?? [];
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
          <ButtonLink href="/oficina/os/nova" size="sm">
            <Plus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            {w.orders.new}
          </ButtonLink>
        )}
      </div>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        {tabs.map((x) => (
          <Link
            key={x.k}
            href={`/oficina/os?s=${x.k}`}
            aria-current={filter === x.k ? "true" : undefined}
            className={clsx("shrink-0 rounded-full border px-3 py-1.5 text-sm", filter === x.k ? "border-graphite bg-graphite text-white" : "border-mist-200 bg-white text-graphite-600 hover:border-graphite-500")}
          >
            {x.label}
          </Link>
        ))}
      </div>

      {orders.length === 0 ? (
        <p className="rounded-xl border border-dashed border-mist-300 bg-white px-6 py-12 text-center text-sm text-graphite-600">{w.orders.empty}</p>
      ) : (
        <ul className="divide-y divide-mist-200 overflow-hidden rounded-xl border border-mist-200 bg-white">
          {orders.map((o) => {
            const v = o.shop_vehicles as unknown as { make: string; model: string; year: number | null; plate: string | null } | null;
            const c = o.clients as unknown as { name: string } | null;
            return (
              <li key={o.id}>
                <Link href={`/oficina/os/${o.id}`} className="flex items-center gap-4 px-5 py-3.5 text-sm hover:bg-mist">
                  <span className="w-14 font-mono font-medium">#{o.number}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{c?.name}</span>
                    <span className="block truncate text-graphite-500">{v && shopVehicleLabel(v)}</span>
                  </span>
                  <span className="hidden w-24 text-graphite-500 sm:block">{shopDate(o.opened_at, locale, tz)}</span>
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
    </div>
  );
}
