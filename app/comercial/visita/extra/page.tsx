import Link from "@/components/app/app-link";
import { AdminPage } from "@/components/admin/ui";
import { ExtraVisitForm } from "@/components/sales/extra-visit-form";
import { requireSales } from "@/lib/sales-auth";
import { asuncionParts } from "@/lib/sales";

export const metadata = { title: "Visita extra" };
export const dynamic = "force-dynamic";

export default async function NewExtraVisit({ searchParams }: { searchParams: Promise<{ rep?: string; deal?: string }> }) {
  const { supabase } = await requireSales();
  const sp = await searchParams;
  const [{ data: reps }, { data: products }, { data: deals }] = await Promise.all([
    supabase.from("sales_reps").select("id, name").eq("active", true).order("name"),
    supabase.from("sales_products").select("id, name").eq("active", true).order("sort").order("name"),
    supabase.from("sales_deals").select("id, business_name, city, rep_id").neq("stage", "lost").order("business_name").limit(2000),
  ]);
  const now = asuncionParts(new Date().toISOString());
  const dealOpts = ((deals ?? []) as { id: string; business_name: string; city: string | null }[]).map((d) => ({ id: d.id, name: d.city ? `${d.business_name} · ${d.city}` : d.business_name }));
  const ok = (v?: string) => (v && /^[0-9a-f-]{36}$/i.test(v) ? v : undefined);
  return (
    <AdminPage
      title="Registrar visita extra"
      subtitle="Atendimento que aconteceu sem estar na agenda (o cliente chamou, apareceu ou o vendedor passou). Entra como realizada e conta no relatório."
      actions={<Link href="/comercial" className="text-sm font-medium text-brand underline">Voltar para a agenda</Link>}
    >
      {(reps ?? []).length === 0 ? (
        <p className="rounded-xl border border-dashed border-mist-200 bg-white px-6 py-10 text-center text-graphite-600">
          Cadastre um vendedor primeiro. <Link href="/comercial/vendedores" className="font-medium text-brand underline">Ir para Vendedores</Link>
        </p>
      ) : (
        <div className="rounded-xl border border-mist-200 bg-white p-4 sm:p-6">
          <ExtraVisitForm reps={reps ?? []} deals={dealOpts} products={products ?? []} today={now.date} now={now.time} defaults={{ rep_id: ok(sp.rep), deal_id: ok(sp.deal) }} />
        </div>
      )}
    </AdminPage>
  );
}
