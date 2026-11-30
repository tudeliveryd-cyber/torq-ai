import Link from "@/components/app/app-link";
import { AdminPage } from "@/components/admin/ui";
import { VisitForm } from "@/components/admin/sales-forms";
import { requireAdmin } from "@/lib/admin";
import { todayAsuncion } from "@/lib/sales";

export const metadata = { title: "Nova visita" };
export const dynamic = "force-dynamic";

export default async function NewVisit({ searchParams }: { searchParams: Promise<{ d?: string; rep?: string }> }) {
  const { supabase } = await requireAdmin();
  const sp = await searchParams;
  const [{ data: reps }, { data: products }] = await Promise.all([
    supabase.from("sales_reps").select("id, name").eq("active", true).order("name"),
    supabase.from("sales_products").select("id, name").eq("active", true).order("sort").order("name"),
  ]);
  const today = todayAsuncion();
  const date = sp.d && /^\d{4}-\d{2}-\d{2}$/.test(sp.d) ? sp.d : today;
  return (
    <AdminPage title="Nova visita" subtitle="A visita aparece na hora no link do vendedor escolhido.">
      {(reps ?? []).length === 0 ? (
        <p className="rounded-xl border border-dashed border-mist-200 bg-white px-6 py-10 text-center text-graphite-600">
          Cadastre um vendedor primeiro. <Link href="/admin/comercial/vendedores" className="font-medium text-brand underline">Ir para Vendedores</Link>
        </p>
      ) : (
        <div className="rounded-xl border border-mist-200 bg-white p-4 sm:p-6">
          <VisitForm reps={reps ?? []} products={products ?? []} today={today} d={{ date, rep_id: sp.rep }} />
        </div>
      )}
    </AdminPage>
  );
}
