import Link from "@/components/app/app-link";
import { AdminPage, Badge, Table, statusTone } from "@/components/admin/ui";
import { date, methodLabel, money, paymentStatusLabel, requireAdmin } from "@/lib/admin";

export const metadata = { title: "Cobranças" };
const FILTERS = ["", "pending", "paid", "canceled"];

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { supabase } = await requireAdmin();
  const { status = "pending" } = await searchParams;
  const valid = FILTERS.includes(status) ? status : "pending";
  const { data } = await supabase.rpc("admin_payments", { p_status: valid || null, p_limit: 300 });
  const rows = (data ?? []) as { id: string; user_id: string; email: string; full_name: string; plan_id: string | null; billing_interval: string | null; amount: number; currency: string; status: string; kind: string; method: string | null; reference: string | null; due_at: string | null; paid_at: string | null; created_at: string }[];
  return (
    <AdminPage title="Cobranças" subtitle="Para confirmar um pagamento, abra o cliente e registre forma, valor e comprovante.">
      <nav className="flex flex-wrap gap-2 text-sm">
        {FILTERS.map((f) => (
          <Link key={f || "all"} href={`?status=${f}`} className={`inline-flex min-h-[40px] items-center rounded-full border px-3.5 ${valid === f ? "border-graphite bg-graphite text-white" : "border-mist-200 bg-white"}`}>
            {f ? paymentStatusLabel[f] : "Todas"}
          </Link>
        ))}
      </nav>
      <Table head={["Cliente", "Plano", "Tipo", "Valor", "Situação", "Vencimento / pagamento", "Forma", ""]} empty={rows.length ? undefined : "Nenhuma cobrança."}>
        {rows.map((r) => (
          <tr key={r.id}>
            <td className="px-4 py-3">
              <span className="font-medium">{r.full_name || r.email}</span>
              <span className="block text-xs text-graphite-500">{r.email}</span>
            </td>
            <td className="px-4 py-3 uppercase">{r.plan_id ?? "—"} {r.billing_interval ? <span className="text-xs normal-case text-graphite-500">({r.billing_interval === "year" ? "anual" : r.billing_interval === "semester" ? "semestral" : "mensal"})</span> : null}</td>
            <td className="px-4 py-3">{r.kind === "renewal" ? "Renovação" : r.kind === "courtesy" ? "Cortesia" : r.kind === "extra" ? "Diagnósticos extras" : "Assinatura"}</td>
            <td className="px-4 py-3 tabular-nums">{money(Number(r.amount), r.currency)}</td>
            <td className="px-4 py-3"><Badge tone={statusTone(r.status)}>{paymentStatusLabel[r.status]}</Badge></td>
            <td className="px-4 py-3">{r.status === "paid" ? date(r.paid_at) : date(r.due_at)}</td>
            <td className="px-4 py-3">{r.method ? methodLabel[r.method] : "—"}{r.reference ? <span className="block text-xs text-graphite-500">{r.reference}</span> : null}</td>
            <td className="px-4 py-3 text-right">
              <Link href={`/admin/usuarios/${r.user_id}`} className="text-sm font-medium text-brand">{r.status === "pending" ? "Confirmar" : "Ver"}</Link>
            </td>
          </tr>
        ))}
      </Table>
    </AdminPage>
  );
}
