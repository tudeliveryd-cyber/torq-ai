import { Clock3, Search, UserPlus } from "lucide-react";
import Link from "@/components/app/app-link";
import { AdminPage, Badge } from "@/components/admin/ui";
import { BackLink } from "@/components/app/back-link";
import { ConfirmAction } from "@/components/admin/forms";
import { removeCustomerDraft } from "@/app/actions/admin";
import { requireAdmin } from "@/lib/admin";
import { draftMissing } from "@/lib/customer-draft";

export const metadata = { title: "Cadastros pendentes" };

interface Row { id: string; label: string; data: Record<string, unknown>; updated_at: string }

export default async function PendingCustomersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { supabase } = await requireAdmin();
  const q = ((await searchParams).q ?? "").trim().slice(0, 80);
  const { data, error } = await supabase.from("admin_customer_drafts").select("id, label, data, updated_at").order("updated_at", { ascending: false }).limit(200);
  const all = (data ?? []) as Row[];
  const norm = (x: string) => x.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const rows = q ? all.filter((r) => norm(`${r.label} ${r.data.name ?? ""} ${r.data.email ?? ""} ${r.data.shop_name ?? ""}`).includes(norm(q))) : all;
  const date = (d: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Asuncion", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(d));
  return (
    <AdminPage
      title="Cadastros pendentes"
      subtitle="Clientes que você começou a cadastrar e ainda faltam dados. Termine de qualquer aparelho."
      actions={
        <Link href="/admin/usuarios/novo" className="inline-flex h-11 items-center gap-2 self-start rounded-lg bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-dark">
          <UserPlus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          Novo cliente
        </Link>
      }
    >
      <BackLink href="/admin/usuarios" label="Usuários" />
      {error && <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Esta lista precisa da migração 23 no Supabase.</p>}
      <form className="relative max-w-md" role="search">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-graphite-500" strokeWidth={1.75} aria-hidden="true" />
        <input name="q" defaultValue={q} placeholder="Nome, e-mail ou oficina" className="h-11 w-full rounded-lg border border-mist-200 bg-white pl-9 pr-3 text-[15px]" />
      </form>
      {rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-mist-200 bg-white px-6 py-12 text-center">
          <Clock3 className="mx-auto h-6 w-6 text-graphite-500" strokeWidth={1.75} aria-hidden="true" />
          <p className="mt-3 font-medium">{q ? "Nenhum pendente com essa busca." : "Nenhum cadastro pendente."}</p>
          <p className="mt-1 text-sm text-graphite-600">No Novo cliente, use “Salvar como pendente” quando faltar algum dado.</p>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2" data-testid="pending-list">
          {rows.map((r) => {
            const miss = draftMissing(r.data);
            const logo = typeof r.data.logo === "string" ? (r.data.logo as string) : "";
            return (
              <li key={r.id} className="min-w-0 rounded-xl border border-mist-200 bg-white p-5" data-testid="pending-item">
                <div className="flex items-start gap-3">
                  {logo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={logo} alt="" className="h-12 w-12 shrink-0 rounded-lg border border-mist-200 object-contain p-0.5" />
                  ) : (
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-mist-200 bg-mist text-sm font-semibold text-graphite-600">
                      {(r.label || "?").slice(0, 2).toUpperCase()}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{r.label || "Sem nome"}</p>
                    <p className="truncate text-sm text-graphite-600">{[r.data.name, r.data.email].filter(Boolean).join(" · ") || "—"}</p>
                    <p className="mt-0.5 text-xs text-graphite-500">Atualizado em {date(r.updated_at)}</p>
                  </div>
                </div>
                <div className="mt-3">
                  {miss.length ? (
                    <div className="flex flex-wrap gap-1.5">
                      <span className="mr-1 text-xs font-medium text-graphite-500">Falta:</span>
                      {miss.map((m) => <Badge key={m} tone={m === "E-mail" || m === "Nome" ? "bad" : "warn"}>{m}</Badge>)}
                    </div>
                  ) : (
                    <Badge tone="ok">Completo, pronto para criar</Badge>
                  )}
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <Link href={`/admin/usuarios/novo?pendente=${r.id}`} className="inline-flex h-10 items-center rounded-lg bg-graphite px-4 text-sm font-medium text-white" data-testid="pending-continue">
                    Continuar cadastro
                  </Link>
                  <ConfirmAction label="Excluir" confirmLabel="Excluir este pendente?" action={removeCustomerDraft.bind(null, r.id)} danger />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </AdminPage>
  );
}
