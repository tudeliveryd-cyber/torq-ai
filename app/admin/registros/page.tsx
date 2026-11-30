import { AdminPage, Badge, Table } from "@/components/admin/ui";
import { dateTime, requireAdmin } from "@/lib/admin";

export const metadata = { title: "Registros" };

export default async function LogsPage() {
  const { supabase } = await requireAdmin();
  const { data } = await supabase.from("app_events").select("*").order("created_at", { ascending: false }).limit(300);
  const rows = (data ?? []) as { id: number; level: string; source: string; message: string; context: unknown; user_id: string | null; created_at: string }[];
  return (
    <AdminPage title="Registros" subtitle="Erros e avisos registrados pelo sistema. Detalhes técnicos completos ficam também nos logs da hospedagem (Vercel > Logs, filtro [TORQ AI]).">
      <Table head={["Quando", "Nível", "Origem", "Mensagem", "Usuário"]} empty={rows.length ? undefined : "Nenhum registro."}>
        {rows.map((r) => (
          <tr key={r.id}>
            <td className="px-4 py-3 whitespace-nowrap">{dateTime(r.created_at)}</td>
            <td className="px-4 py-3"><Badge tone={r.level === "error" ? "bad" : r.level === "warn" ? "warn" : "neutral"}>{r.level}</Badge></td>
            <td className="px-4 py-3 tabular-nums text-xs">{r.source}</td>
            <td className="px-4 py-3">
              {r.message}
              {r.context ? <pre className="mt-1 max-w-xl overflow-x-auto whitespace-pre-wrap text-xs text-graphite-500">{JSON.stringify(r.context)}</pre> : null}
            </td>
            <td className="px-4 py-3 tabular-nums text-xs">{r.user_id?.slice(0, 8) ?? "—"}</td>
          </tr>
        ))}
      </Table>
    </AdminPage>
  );
}
