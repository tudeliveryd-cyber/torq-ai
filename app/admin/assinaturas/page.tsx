import Link from "@/components/app/app-link";
import { AdminPage, Badge, Table, statusTone } from "@/components/admin/ui";
import { date, requireAdmin, subscriptionStatusLabel } from "@/lib/admin";

export const metadata = { title: "Assinaturas" };
const FILTERS = ["", "active", "past_due", "pending", "expired", "canceled"];

export default async function SubscriptionsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { supabase } = await requireAdmin();
  const { status = "" } = await searchParams;
  const valid = FILTERS.includes(status) ? status : "";
  const { data } = await supabase.rpc("admin_subscriptions", { p_status: valid || null, p_limit: 300 });
  const rows = (data ?? []) as { id: string; user_id: string; email: string; full_name: string; plan_id: string; billing_interval: string; status: string; current_period_end: string | null; cancel_at_period_end: boolean; provider: string; created_at: string }[];
  return (
    <AdminPage title="Assinaturas">
      <nav className="flex flex-wrap gap-2 text-sm">
        {FILTERS.map((f) => (
          <Link key={f || "all"} href={f ? `?status=${f}` : "?"} className={`inline-flex min-h-[40px] items-center rounded-full border px-3.5 ${valid === f ? "border-graphite bg-graphite text-white" : "border-mist-200 bg-white"}`}>
            {f ? subscriptionStatusLabel[f] : "Todas"}
          </Link>
        ))}
      </nav>
      <Table head={["Cliente", "Plano", "Período", "Situação", "Vence em", "Origem", "Criada"]} empty={rows.length ? undefined : "Nenhuma assinatura."}>
        {rows.map((r) => (
          <tr key={r.id}>
            <td className="px-4 py-3">
              <Link href={`/admin/usuarios/${r.user_id}`} className="font-medium text-brand">{r.full_name || r.email}</Link>
              <span className="block text-xs text-graphite-500">{r.email}</span>
            </td>
            <td className="px-4 py-3 font-medium uppercase">{r.plan_id}</td>
            <td className="px-4 py-3">{r.billing_interval === "year" ? "Anual" : r.billing_interval === "semester" ? "Semestral" : "Mensal"}</td>
            <td className="px-4 py-3">
              <Badge tone={statusTone(r.status)}>{subscriptionStatusLabel[r.status]}</Badge>
              {r.cancel_at_period_end && <span className="block text-xs text-graphite-500">cancela no fim</span>}
            </td>
            <td className="px-4 py-3">{date(r.current_period_end)}</td>
            <td className="px-4 py-3">{r.provider === "courtesy" ? "Cortesia" : r.provider === "manual" ? "Manual" : r.provider}</td>
            <td className="px-4 py-3">{date(r.created_at)}</td>
          </tr>
        ))}
      </Table>
    </AdminPage>
  );
}
