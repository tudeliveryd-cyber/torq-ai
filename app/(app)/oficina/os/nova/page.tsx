import { redirect } from "next/navigation";
import { BackLink } from "@/components/app/back-link";
import { ButtonLink } from "@/components/ui/button";
import { NewOrderForm } from "@/components/workshop/order-forms";
import { getDictionary } from "@/lib/i18n/server";
import { createClient, getUser } from "@/lib/supabase/server";
import { getMyWorkshop } from "@/lib/workshop";
import { pickerClients } from "@/lib/workshop-search";

export default async function NewOrderPage({ searchParams }: { searchParams: Promise<{ cliente?: string }> }) {
  const [{ t }, mine, sp, user] = await Promise.all([getDictionary(), getMyWorkshop(), searchParams, getUser()]);
  if (!mine?.canWrite) redirect("/oficina/os");
  const ws = mine.workshop!;
  const w = t.app.workshop;
  const supabase = await createClient();
  // Os primeiros clientes por nome (e o cliente vindo da ficha); os demais são encontrados pela busca do seletor
  const [{ clients: picker, total }, { data: convs }] = await Promise.all([
    pickerClients(supabase, ws.id, { include: sp.cliente && /^[0-9a-f-]{36}$/i.test(sp.cliente) ? sp.cliente : null, limit: 30 }),
    supabase.from("conversations").select("id, title").eq("user_id", user!.id).order("updated_at", { ascending: false }).limit(30),
  ]);
  const list = picker.filter((c) => c.vehicles.length > 0).map((c) => ({ id: c.id, name: c.name }));
  const vehicles = picker.flatMap((c) => c.vehicles.map((v) => ({ id: v.id, client_id: c.id, label: v.label })));

  return (
    <div className="max-w-2xl space-y-6">
      <BackLink href="/oficina/os" label={w.orders.title} />
      <h1 className="h-display text-2xl">{w.orders.new}</h1>
      <section className="rounded-xl border border-mist-200 bg-white p-6">
        {list.length === 0 && total <= picker.length ? (
          <div className="space-y-4">
            <p className="text-sm text-graphite-600">{w.orders.needClient}</p>
            <ButtonLink href="/oficina/clientes/novo" size="sm">{w.clients.new}</ButtonLink>
          </div>
        ) : (
          <NewOrderForm
            t={w}
            clients={list}
            vehicles={vehicles}
            totalClients={total}
            conversations={convs ?? []}
            defaultClient={list.some((c) => c.id === sp.cliente) ? sp.cliente : undefined}
            submit={w.orders.new}
          />
        )}
      </section>
    </div>
  );
}
