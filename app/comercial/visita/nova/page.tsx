import Link from "@/components/app/app-link";
import { AdminPage } from "@/components/admin/ui";
import { VisitForm } from "@/components/admin/sales-forms";
import { requireSales } from "@/lib/sales-auth";
import { todayAsuncion } from "@/lib/sales";

export const metadata = { title: "Nova visita" };
export const dynamic = "force-dynamic";

export default async function NewVisit({ searchParams }: { searchParams: Promise<{ d?: string; rep?: string; deal?: string }> }) {
  const { supabase } = await requireSales();
  const sp = await searchParams;
  const [{ data: reps }, { data: products }] = await Promise.all([
    supabase.from("sales_reps").select("id, name").eq("active", true).order("name"),
    supabase.from("sales_products").select("id, name").eq("active", true).order("sort").order("name"),
  ]);
  const today = todayAsuncion();
  // Nova atividade para uma empresa que já está no funil
  const { data: deal } = sp.deal && /^[0-9a-f-]{36}$/i.test(sp.deal) ? await supabase.from("sales_deals").select("*").eq("id", sp.deal).maybeSingle() : { data: null };
  const date = sp.d && /^\d{4}-\d{2}-\d{2}$/.test(sp.d) ? sp.d : today;
  return (
    <AdminPage title={deal ? `Nova atividade · ${deal.business_name}` : "Nova visita"} subtitle={deal ? "Fica no histórico desta empresa e aparece no link do vendedor." : "Cria a empresa no funil (Novo contato) e a visita aparece na hora no link do vendedor."}>
      {(reps ?? []).length === 0 ? (
        <p className="rounded-xl border border-dashed border-mist-200 bg-white px-6 py-10 text-center text-graphite-600">
          Cadastre um vendedor primeiro. <Link href="/comercial/vendedores" className="font-medium text-brand underline">Ir para Vendedores</Link>
        </p>
      ) : (
        <div className="rounded-xl border border-mist-200 bg-white p-4 sm:p-6">
          <VisitForm reps={reps ?? []} products={products ?? []} today={today} d={deal ? { date, deal_id: deal.id, rep_id: deal.rep_id ?? sp.rep, business_name: deal.business_name, contact_name: deal.contact_name ?? "", contact_phone: deal.contact_phone ?? "", address: deal.address ?? "", city: deal.city ?? "", maps_url: deal.maps_url ?? "", product_ids: deal.product_ids } : { date, rep_id: sp.rep }} />
        </div>
      )}
    </AdminPage>
  );
}
