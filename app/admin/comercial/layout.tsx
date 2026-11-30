import { SalesNav } from "@/components/admin/sales-nav";
import { requireAdmin } from "@/lib/admin";

export const dynamic = "force-dynamic";

export default async function SalesLayout({ children }: { children: React.ReactNode }) {
  const { supabase } = await requireAdmin();
  const { data } = await supabase.from("sales_visits").select("parent_id").eq("status", "scheduled").limit(2000);
  const count = (data ?? []).filter((r: { parent_id: string | null }) => r.parent_id).length;
  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 pt-8 sm:px-8 sm:pt-10">
      <div>
        <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-brand">Araújo Tech · Comercial</p>
        <SalesNav pending={count ?? 0} />
      </div>
      <div className="-mx-4 sm:-mx-8">{children}</div>
    </div>
  );
}
