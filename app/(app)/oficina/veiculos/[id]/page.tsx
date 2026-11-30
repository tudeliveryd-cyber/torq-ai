import Link from "@/components/app/app-link";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/app/back-link";
import { ConfirmDelete } from "@/components/app/confirm-delete";
import { deleteShopVehicle } from "@/app/actions/workshop";
import { ShopVehicleForm } from "@/components/workshop/client-forms";
import { getDictionary } from "@/lib/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getMyWorkshop, shopDate, shopMoney, usageUnit, workshopTz, type ShopVehicle } from "@/lib/workshop";

export default async function ShopVehiclePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [{ t, locale }, mine] = await Promise.all([getDictionary(), getMyWorkshop()]);
  if (!mine?.workshop) return null; // o layout mostra o cadastro da oficina
  const ws = mine.workshop;
  const w = t.app.workshop;
  const tz = workshopTz(ws.country);
  const supabase = await createClient();
  const { data: vehicle } = await supabase.from("shop_vehicles").select("*, clients(id, name)").eq("id", id).eq("workshop_id", ws.id).maybeSingle();
  if (!vehicle) notFound();
  const v = vehicle as ShopVehicle & { clients: { id: string; name: string } };
  const { data: orders } = await supabase
    .from("service_orders")
    .select("id, number, status, total, opened_at, mileage, complaint, diagnosis, service_order_items(description, kind)")
    .eq("vehicle_id", id)
    .order("opened_at", { ascending: false })
    .limit(100);

  return (
    <div className="space-y-8">
      <BackLink href={`/oficina/clientes/${v.clients.id}`} label={v.clients.name} />
      <div>
        <p className="text-[12.5px] font-medium text-graphite-500">{w.vehicles.title}</p>
        <h1 className="h-display mt-1 text-2xl">{v.make} {v.model} {v.year ?? ""}</h1>
        <p className="mt-1 text-sm text-graphite-600">
          {[t.app.garage.categories[v.category as keyof typeof t.app.garage.categories] ?? null, v.plate, v.vin, v.engine, v.mileage != null ? `${v.mileage.toLocaleString(locale === "pt" ? "pt-BR" : "es-PY")} ${usageUnit(v.category)}` : null].filter(Boolean).join(" · ") || "—"}
        </p>
      </div>

      {mine!.canWrite && (
        <details className="rounded-xl border border-mist-200 bg-white p-5 [&_summary]:cursor-pointer">
          <summary className="flex min-h-[44px] cursor-pointer items-center text-sm font-medium text-brand">{t.app.common.edit}</summary>
          <div className="mt-4">
            <ShopVehicleForm t={w} g={t.app.garage} clientId={v.client_id} vehicle={v} submit={t.app.common.save} specialties={mine?.specialties} />
          </div>
        </details>
      )}

      <section className="space-y-4">
        <h2 className="font-semibold">{w.vehicles.history}</h2>
        {(orders ?? []).length === 0 ? (
          <p className="text-sm text-graphite-600">{w.clients.noHistory}</p>
        ) : (
          <ol className="space-y-3">
            {(orders ?? []).map((o) => (
              <li key={o.id}>
                <Link href={`/oficina/os/${o.id}`} className="block rounded-xl border border-mist-200 bg-white p-5 hover:border-graphite-500">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                    <span className="tabular-nums font-medium">#{o.number} · {shopDate(o.opened_at, locale, tz)}</span>
                    <span className="text-graphite-500">
                      {w.orders.status[o.status]} · <span className="tabular-nums">{shopMoney(Number(o.total), ws.currency, locale)}</span>
                    </span>
                  </div>
                  {o.mileage != null && <p className="mt-1 text-xs text-graphite-500">{o.mileage.toLocaleString(locale === "pt" ? "pt-BR" : "es-PY")} {usageUnit(v.category)}</p>}
                  {o.complaint && <p className="mt-2 text-sm"><span className="text-graphite-500">{w.fields.complaint}: </span>{o.complaint}</p>}
                  {o.diagnosis && <p className="mt-1 text-sm"><span className="text-graphite-500">{w.fields.diagnosis}: </span>{o.diagnosis}</p>}
                  {(o.service_order_items ?? []).length > 0 && (
                    <p className="mt-2 text-sm text-graphite-600">{(o.service_order_items as { description: string }[]).map((i) => i.description).join(" · ")}</p>
                  )}
                </Link>
              </li>
            ))}
          </ol>
        )}
      </section>

      {mine!.canWrite && mine!.role === "owner" && (
        <div className="border-t border-mist-200 pt-6" data-testid="vehicle-delete">
          {(orders ?? []).length === 0 ? (
            <ConfirmDelete action={deleteShopVehicle.bind(null, v.id)} label={w.vehicles.delete} warning={w.vehicles.deleteWarning} confirmLabel={t.app.common.confirmDelete} cancelLabel={t.app.common.cancel} />
          ) : (
            <p className="text-xs text-graphite-500">{w.vehicles.hasOrders}</p>
          )}
        </div>
      )}
    </div>
  );
}
