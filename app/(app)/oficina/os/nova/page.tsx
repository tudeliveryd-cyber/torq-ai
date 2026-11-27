import { redirect } from "next/navigation";
import { BackLink } from "@/components/app/back-link";
import { ButtonLink } from "@/components/ui/button";
import { NewOrderForm } from "@/components/workshop/order-forms";
import { getDictionary } from "@/lib/i18n/server";
import { createClient, getUser } from "@/lib/supabase/server";
import { getMyWorkshop, shopVehicleLabel, type ShopVehicle } from "@/lib/workshop";

export default async function NewOrderPage({ searchParams }: { searchParams: Promise<{ cliente?: string }> }) {
  const [{ t }, mine, sp, user] = await Promise.all([getDictionary(), getMyWorkshop(), searchParams, getUser()]);
  if (!mine?.canWrite) redirect("/oficina/os");
  const ws = mine.workshop!;
  const w = t.app.workshop;
  const supabase = await createClient();
  const [{ data: clients }, { data: vehicles }, { data: convs }] = await Promise.all([
    supabase.from("clients").select("id, name").eq("workshop_id", ws.id).order("name").limit(1000),
    supabase.from("shop_vehicles").select("id, client_id, make, model, year, plate").eq("workshop_id", ws.id).limit(3000),
    supabase.from("conversations").select("id, title").eq("user_id", user!.id).order("updated_at", { ascending: false }).limit(30),
  ]);
  const withVehicle = new Set((vehicles ?? []).map((v) => v.client_id));
  const list = (clients ?? []).filter((c) => withVehicle.has(c.id));

  return (
    <div className="max-w-2xl space-y-6">
      <BackLink href="/oficina/os" label={w.orders.title} />
      <h1 className="h-display text-2xl">{w.orders.new}</h1>
      <section className="rounded-xl border border-mist-200 bg-white p-6">
        {list.length === 0 ? (
          <div className="space-y-4">
            <p className="text-sm text-graphite-600">{w.orders.needClient}</p>
            <ButtonLink href="/oficina/clientes/novo" size="sm">{w.clients.new}</ButtonLink>
          </div>
        ) : (
          <NewOrderForm
            t={w}
            clients={list}
            vehicles={(vehicles ?? []).map((v) => ({ id: v.id, client_id: v.client_id, label: shopVehicleLabel(v as ShopVehicle) }))}
            conversations={convs ?? []}
            defaultClient={list.some((c) => c.id === sp.cliente) ? sp.cliente : undefined}
            submit={w.orders.new}
          />
        )}
      </section>
    </div>
  );
}
