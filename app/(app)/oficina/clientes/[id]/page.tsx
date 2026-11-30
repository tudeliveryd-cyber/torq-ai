import Link from "@/components/app/app-link";
import { notFound } from "next/navigation";
import { FilePlus2 } from "lucide-react";
import { BackLink } from "@/components/app/back-link";
import { ConfirmDelete } from "@/components/app/confirm-delete";
import { ButtonLink } from "@/components/ui/button";
import { EditClient, ShopVehicleForm, type ShopClient } from "@/components/workshop/client-forms";
import { deleteClient } from "@/app/actions/workshop";
import { getDictionary } from "@/lib/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getMyWorkshop, shopDate, shopMoney, shopVehicleLabel, usageUnit, workshopTz, type ShopVehicle } from "@/lib/workshop";

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [{ t, locale }, mine] = await Promise.all([getDictionary(), getMyWorkshop()]);
  if (!mine?.workshop) return null; // o layout mostra o cadastro da oficina
  const ws = mine.workshop;
  const w = t.app.workshop;
  const tz = workshopTz(ws.country);
  const supabase = await createClient();
  const [{ data: client }, { data: vehicles }, { data: orders }] = await Promise.all([
    supabase.from("clients").select("*").eq("id", id).eq("workshop_id", ws.id).maybeSingle(),
    supabase.from("shop_vehicles").select("*").eq("client_id", id).order("created_at"),
    supabase.from("service_orders").select("id, number, status, total, opened_at, vehicle_id").eq("client_id", id).order("opened_at", { ascending: false }).limit(100),
  ]);
  if (!client) notFound();
  const c = client as ShopClient;
  const vs = (vehicles ?? []) as ShopVehicle[];
  const vName = new Map(vs.map((v) => [v.id, shopVehicleLabel(v)]));

  return (
    <div className="space-y-8">
      <BackLink href="/oficina/clientes" label={w.clients.title} />
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="h-display text-2xl">{c.name}</h1>
          <p className="mt-1 text-sm text-graphite-600">{[c.phone, c.email, c.document].filter(Boolean).join(" · ") || "—"}</p>
          {c.notes && <p className="mt-2 max-w-xl whitespace-pre-line text-sm text-graphite-600">{c.notes}</p>}
        </div>
        {mine!.canWrite && vs.length > 0 && (
          <ButtonLink href={`/oficina/os/nova?cliente=${c.id}`} size="sm">
            <FilePlus2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            {w.home.newOrder}
          </ButtonLink>
        )}
      </div>
      {mine!.canWrite && <EditClient t={w} client={c} common={t.app.common} />}

      <section className="space-y-4">
        <h2 className="font-semibold">{w.clients.vehicles}</h2>
        {vs.length === 0 ? (
          <p className="text-sm text-graphite-600">{w.clients.noVehicles}</p>
        ) : (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {vs.map((v) => (
              <li key={v.id}>
                <Link href={`/oficina/veiculos/${v.id}`} className="block rounded-xl border border-mist-200 bg-white p-4 hover:border-graphite-500">
                  <p className="font-medium">{v.make} {v.model} {v.year ?? ""}</p>
                  <p className="mt-0.5 text-sm text-graphite-500">{[t.app.garage.categories[v.category as keyof typeof t.app.garage.categories] ?? null, v.plate, v.engine, v.mileage != null ? `${v.mileage.toLocaleString(locale === "pt" ? "pt-BR" : "es-PY")} ${usageUnit(v.category)}` : null].filter(Boolean).join(" · ") || "—"}</p>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {mine!.canWrite && (
          <details className="rounded-xl border border-mist-200 bg-white p-5 [&_summary]:cursor-pointer">
            <summary className="flex min-h-[44px] cursor-pointer items-center text-sm font-medium text-brand">{w.clients.addVehicle}</summary>
            <div className="mt-4">
              <ShopVehicleForm t={w} g={t.app.garage} clientId={c.id} submit={w.clients.addVehicle} specialties={mine.specialties} />
            </div>
          </details>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="font-semibold">{w.clients.history}</h2>
        {(orders ?? []).length === 0 ? (
          <p className="text-sm text-graphite-600">{w.clients.noHistory}</p>
        ) : (
          <ul className="divide-y divide-mist-200 overflow-hidden rounded-xl border border-mist-200 bg-white">
            {(orders ?? []).map((o) => (
              <li key={o.id}>
                <Link href={`/oficina/os/${o.id}`} className="flex items-center gap-4 px-5 py-3 text-sm hover:bg-mist">
                  <span className="w-14 tabular-nums">#{o.number}</span>
                  <span className="w-24 text-graphite-500">{shopDate(o.opened_at, locale, tz)}</span>
                  <span className="min-w-0 flex-1 truncate">{vName.get(o.vehicle_id)}</span>
                  <span className="hidden text-graphite-500 sm:block">{w.orders.status[o.status]}</span>
                  <span className="tabular-nums">{shopMoney(Number(o.total), ws.currency, locale)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {mine!.canWrite && mine!.role === "owner" && (
        <div className="border-t border-mist-200 pt-6">
          {(orders ?? []).length === 0 ? (
            <ConfirmDelete action={deleteClient.bind(null, c.id)} label={t.app.common.delete} confirmLabel={t.app.common.confirmDelete} cancelLabel={t.app.common.cancel} />
          ) : (
            <p className="text-xs text-graphite-500">{w.errors.in_use}</p>
          )}
        </div>
      )}
    </div>
  );
}
