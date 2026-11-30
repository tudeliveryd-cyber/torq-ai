import { notFound } from "next/navigation";
import { AdminPage } from "@/components/admin/ui";
import { AdminForm, ConfirmAction, RunAction } from "@/components/admin/forms";
import { Field, Input } from "@/components/ui/field";
import { PasswordInput } from "@/components/ui/password-input";
import { requireSales } from "@/lib/sales-auth";
import { createStaff, deleteSalesDemo, loadSalesDemo, removeStaff } from "@/app/actions/sales";
import { fmtDateShort } from "@/lib/sales-labels";

export const metadata = { title: "Equipe comercial" };
export const dynamic = "force-dynamic";

export default async function SalesTeam() {
  const { supabase, isAdmin } = await requireSales();
  if (!isAdmin) notFound();
  const [{ data: staff }, { count: demo }] = await Promise.all([
    supabase.from("sales_staff").select("user_id, name, created_at").order("name"),
    supabase.from("sales_deals").select("id", { count: "exact", head: true }).eq("demo", true),
  ]);
  return (
    <AdminPage title="Equipe comercial" subtitle="Acesso para quem agenda junto com você (ex.: seu sócio). Entra com usuário e senha e vê só o Comercial: funil, agenda, clientes e vencimentos. Não vê cobranças nem usuários do TORQ.">
      <section className="rounded-xl border border-mist-200 bg-white p-4 sm:p-6">
        <h2 className="text-sm font-semibold">Novo acesso</h2>
        <div className="mt-4">
          <AdminForm action={createStaff} submitLabel="Criar acesso">
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Nome"><Input name="name" required minLength={2} maxLength={120} data-testid="staff-name" /></Field>
              <Field label="Usuário" hint="Ex.: socio.comercial"><Input name="username" required autoCapitalize="none" autoCorrect="off" maxLength={40} data-testid="staff-username" /></Field>
              <Field label="Senha" hint="Mínimo 8 caracteres"><PasswordInput name="password" required minLength={8} autoComplete="new-password" data-testid="staff-password" /></Field>
            </div>
          </AdminForm>
        </div>
      </section>

      <section className="space-y-2" data-testid="staff-list">
        {((staff ?? []) as { user_id: string; name: string; created_at: string }[]).map((s) => (
          <div key={s.user_id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-mist-200 bg-white p-4">
            <div>
              <p className="font-semibold">{s.name}</p>
              <p className="text-sm text-graphite-500">Desde {fmtDateShort(s.created_at, "pt")}</p>
            </div>
            <ConfirmAction label="Remover acesso" confirmLabel="Confirmar remoção" danger action={removeStaff.bind(null, s.user_id)} />
          </div>
        ))}
        {!(staff ?? []).length && <p className="rounded-xl border border-dashed border-mist-200 bg-white px-6 py-8 text-center text-sm text-graphite-600">Ninguém além de você por enquanto.</p>}
      </section>

      <section className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4" data-testid="sales-demo">
        <h2 className="text-sm font-semibold">Dados de exemplo (para testar)</h2>
        <p className="text-sm text-graphite-700">Cria vendedores, empresas em todas as etapas do funil, retornos para janeiro e fevereiro e clientes com vencimento. Tudo marcado como exemplo e sem telefones. Apague antes de usar de verdade.</p>
        {(demo ?? 0) > 0 ? <RunAction label="Apagar dados de exemplo" action={deleteSalesDemo} /> : <RunAction label="Carregar dados de exemplo" action={loadSalesDemo} />}
      </section>
    </AdminPage>
  );
}
