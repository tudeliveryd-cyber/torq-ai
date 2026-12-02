import { AdminPage } from "@/components/admin/ui";
import { AdminVisitRow } from "@/components/admin/sales-visit-row";
import { requireSales } from "@/lib/sales-auth";
import type { SalesVisit } from "@/lib/sales";
import { fmtDateShort } from "@/lib/sales-labels";

export const metadata = { title: "Retornos pendentes" };
export const dynamic = "force-dynamic";

export default async function SalesReturns({ searchParams }: { searchParams: Promise<{ rep?: string }> }) {
  const { supabase } = await requireSales();
  const rep = (await searchParams).rep ?? "";
  let q = supabase.from("sales_visits").select("*").eq("status", "scheduled").order("scheduled_at").limit(1000);
  if (rep) q = q.eq("rep_id", rep);
  const [{ data }, { data: reps }] = await Promise.all([q, supabase.from("sales_reps").select("id, name").order("name")]);
  const rows = ((data ?? []) as SalesVisit[]).filter((v) => v.parent_id && v.kind !== "install" && !v.deleted_at);
  const parents = rows.length ? (((await supabase.from("sales_visits").select("id, scheduled_at, reported_at, interest").in("id", rows.map((r) => r.parent_id!))).data ?? []) as Pick<SalesVisit, "id" | "scheduled_at" | "reported_at" | "interest">[]) : [];
  const parentOf = new Map(parents.map((p) => [p.id, p]));
  const repName = new Map(((reps ?? []) as { id: string; name: string }[]).map((r) => [r.id, r.name]));
  const now = Date.now();
  return (
    <AdminPage title="Retornos pendentes" subtitle="Novos contatos agendados depois de uma visita, ainda não feitos. Os atrasados aparecem primeiro em vermelho.">
      <form className="flex gap-2">
        <select name="rep" defaultValue={rep} className="h-11 rounded-lg border border-mist-200 bg-white px-3 text-sm">
          <option value="">Todos os vendedores</option>
          {((reps ?? []) as { id: string; name: string }[]).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
        <button className="h-11 rounded-lg bg-graphite px-4 text-sm font-semibold text-white">Filtrar</button>
      </form>
      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-mist-200 bg-white px-6 py-12 text-center text-graphite-600">Nenhum retorno pendente.</p>
      ) : (
        <div className="space-y-2" data-testid="returns-list">
          {rows.map((v) => {
            const p = parentOf.get(v.parent_id!);
            return (
              <div key={v.id}>
                <AdminVisitRow v={v} rep={repName.get(v.rep_id)} overdue={new Date(v.scheduled_at).getTime() < now - 2 * 3600e3} date={fmtDateShort(v.scheduled_at, "pt").slice(0, 5)} />
                {p && <p className="px-4 pt-1 text-xs text-graphite-500">Último contato: {fmtDateShort(p.reported_at ?? p.scheduled_at, "pt")}{v.instructions ? ` · Motivo: ${v.instructions}` : ""}</p>}
              </div>
            );
          })}
        </div>
      )}
    </AdminPage>
  );
}
