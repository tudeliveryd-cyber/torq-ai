import Link from "@/components/app/app-link";
import { AdminPage, Badge } from "@/components/admin/ui";
import { AdminForm } from "@/components/admin/forms";
import { Alert, Field, Select } from "@/components/ui/field";
import { updateTicket } from "@/app/actions/admin";
import { dateTime, requireAdmin } from "@/lib/admin";

export const metadata = { title: "Suporte" };
const topics: Record<string, string> = { support: "Suporte técnico", billing: "Pagamento", workshop: "Oficinas", privacy: "Privacidade", other: "Outro" };
const statusLabel: Record<string, string> = { open: "Aberto", answered: "Respondido", closed: "Encerrado" };

export default async function SupportPage({ searchParams }: { searchParams: Promise<{ status?: string; ok?: string }> }) {
  const { supabase } = await requireAdmin();
  const { status = "open", ok } = await searchParams;
  let q = supabase.from("support_tickets").select("*").order("created_at", { ascending: false }).limit(200);
  if (["open", "answered", "closed"].includes(status)) q = q.eq("status", status);
  const { data } = await q;
  const rows = (data ?? []) as { id: string; user_id: string | null; name: string; email: string; topic: string; subject: string; message: string; status: string; admin_note: string | null; created_at: string }[];
  return (
    <AdminPage title="Suporte" subtitle="Mensagens enviadas pela página de contato. Responda pelo e-mail do cliente.">
      <nav className="flex flex-wrap gap-2 text-sm">
        {["open", "answered", "closed", "all"].map((f) => (
          <Link key={f} href={`?status=${f}`} className={`inline-flex min-h-[40px] items-center rounded-full border px-3.5 ${status === f ? "border-graphite bg-graphite text-white" : "border-mist-200 bg-white"}`}>
            {f === "all" ? "Todos" : statusLabel[f]}
          </Link>
        ))}
      </nav>
      {ok && <Alert tone="success">Chamado atualizado.</Alert>}
      {rows.length === 0 && <p className="rounded-xl border border-mist-200 bg-white p-6 text-sm text-graphite-600">Nenhum chamado.</p>}
      <div className="space-y-4">
        {rows.map((r) => (
          <article key={r.id} className="rounded-xl border border-mist-200 bg-white p-6">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-semibold">{r.subject}</h2>
              <Badge tone={r.status === "open" ? "warn" : r.status === "answered" ? "ok" : "neutral"}>{statusLabel[r.status]}</Badge>
              <Badge>{topics[r.topic] ?? r.topic}</Badge>
            </div>
            <p className="mt-1 text-sm text-graphite-600">
              {r.name} · <a href={`mailto:${r.email}?subject=${encodeURIComponent(`Re: ${r.subject}`)}`} className="text-brand">{r.email}</a> · {dateTime(r.created_at)}
              {r.user_id && <> · <Link href={`/admin/usuarios/${r.user_id}`} className="text-brand">ver cliente</Link></>}
            </p>
            <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed">{r.message}</p>
            <AdminForm action={updateTicket} submitLabel="Salvar" okHref={`/admin/suporte?status=${status}&ok=1`} className="mt-5 grid gap-3 border-t border-mist-200 pt-4 sm:grid-cols-[180px_1fr_auto] sm:items-end">
              <input type="hidden" name="id" value={r.id} />
              <Field label="Situação">
                <Select name="status" defaultValue={r.status}>
                  {Object.entries(statusLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </Select>
              </Field>
              <Field label="Anotação interna">
                <textarea name="admin_note" defaultValue={r.admin_note ?? ""} maxLength={2000} rows={1} className="min-h-11 w-full rounded-lg border border-mist-200 px-3 py-2.5 text-[15px] outline-none focus:border-brand" />
              </Field>
            </AdminForm>
          </article>
        ))}
      </div>
    </AdminPage>
  );
}
