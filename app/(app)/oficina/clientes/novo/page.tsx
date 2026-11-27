import { redirect } from "next/navigation";
import { BackLink } from "@/components/app/back-link";
import { ClientForm } from "@/components/workshop/client-forms";
import { getDictionary } from "@/lib/i18n/server";
import { getMyWorkshop } from "@/lib/workshop";

export default async function NewClientPage() {
  const [{ t }, mine] = await Promise.all([getDictionary(), getMyWorkshop()]);
  if (!mine?.canWrite) redirect("/oficina/clientes");
  const w = t.app.workshop;
  return (
    <div className="max-w-2xl space-y-6">
      <BackLink href="/oficina/clientes" label={w.clients.title} />
      <h1 className="h-display text-2xl">{w.clients.new}</h1>
      <section className="rounded-xl border border-mist-200 bg-white p-6">
        <ClientForm t={w} submit={t.app.common.save} />
      </section>
    </div>
  );
}
