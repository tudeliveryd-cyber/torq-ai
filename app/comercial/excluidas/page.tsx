import Link from "@/components/app/app-link";
import { AdminPage } from "@/components/admin/ui";
import { AdminVisitRow } from "@/components/admin/sales-visit-row";
import { RestoreVisitButton } from "@/components/admin/sales-visit-actions";
import { requireSales } from "@/lib/sales-auth";
import type { SalesVisit } from "@/lib/sales";
import { fmtDateShort, fmtDateTime } from "@/lib/sales-labels";

export const metadata = { title: "Visitas excluídas" };
export const dynamic = "force-dynamic";

export default async function DeletedVisits() {
  const { supabase } = await requireSales();
  const [{ data, error }, { data: reps }] = await Promise.all([
    supabase.from("sales_visits").select("*").not("deleted_at", "is", null).order("deleted_at", { ascending: false }).limit(500),
    supabase.from("sales_reps").select("id, name"),
  ]);
  const rows = (data ?? []) as SalesVisit[];
  const repName = new Map(((reps ?? []) as { id: string; name: string }[]).map((r) => [r.id, r.name]));
  return (
    <AdminPage
      title="Visitas excluídas"
      subtitle="Nada é apagado de verdade: restaure a visita para ela voltar à agenda e ao link do vendedor. As já realizadas continuam no histórico e no relatório."
      actions={<Link href="/comercial" className="text-sm font-medium text-brand underline">Voltar para a agenda</Link>}
    >
      {error && <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Esta tela precisa da migração 29 no Supabase.</p>}
      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-mist-200 bg-white px-6 py-12 text-center text-graphite-600">Nenhuma visita excluída.</p>
      ) : (
        <div className="space-y-3" data-testid="deleted-list">
          {rows.map((v) => (
            <div key={v.id} className="space-y-2">
              <AdminVisitRow v={v} rep={repName.get(v.rep_id)} date={fmtDateShort(v.scheduled_at, "pt").slice(0, 5)} />
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <p className="text-xs text-graphite-500">
                  Excluída em {fmtDateTime(v.deleted_at!, "pt")}{v.deleted_by ? ` por ${v.deleted_by}` : ""}{v.delete_reason ? ` · Motivo: ${v.delete_reason}` : ""}
                </p>
                <RestoreVisitButton id={v.id} />
              </div>
            </div>
          ))}
        </div>
      )}
    </AdminPage>
  );
}
