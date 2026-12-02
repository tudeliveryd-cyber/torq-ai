import { AdminPage, Badge } from "@/components/admin/ui";
import { AdminForm, ConfirmAction } from "@/components/admin/forms";
import { RepLinkForm } from "@/components/admin/sales-forms";
import { Field, Input, Select } from "@/components/ui/field";
import { requireSales } from "@/lib/sales-auth";
import { revokeRepLinkById, saveRep } from "@/app/actions/sales";
import type { SalesRep } from "@/lib/sales";
import { fmtDateShort } from "@/lib/sales-labels";

export const metadata = { title: "Vendedores" };
export const dynamic = "force-dynamic";

function RepFields({ r }: { r?: SalesRep }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {r && <input type="hidden" name="id" value={r.id} />}
      {r?.is_owner && <input type="hidden" name="was_owner" value="1" />}
      <Field label="Nome"><Input name="name" defaultValue={r?.name} required minLength={2} maxLength={120} /></Field>
      <Field label="Telefone / WhatsApp"><Input name="phone" type="tel" defaultValue={r?.phone ?? ""} maxLength={30} /></Field>
      <Field label="Observações"><Input name="notes" defaultValue={r?.notes ?? ""} maxLength={500} /></Field>
      <Field label="Tipo">
        <Select name="role" defaultValue={r?.is_owner ? "owner" : "seller"} data-testid="rep-role">
          <option value="seller">Vendedor</option>
          <option value="owner">Dono / sócio</option>
        </Select>
      </Field>
      <Field label="Situação">
        <Select name="active" defaultValue={r && !r.active ? "off" : "on"}>
          <option value="on">Ativo</option>
          <option value="off">Desativado</option>
        </Select>
      </Field>
    </div>
  );
}

export default async function SalesReps() {
  const { supabase } = await requireSales();
  const { data } = await supabase.from("sales_reps").select("*").order("active", { ascending: false }).order("name");
  const reps = ((data ?? []) as SalesRep[]).sort((a, b) => Number(!!b.is_owner) - Number(!!a.is_owner));
  const now = Date.now();
  return (
    <AdminPage title="Vendedores" subtitle="Cada vendedor recebe um link próprio para ver as visitas no celular. Para ter o seu link de dono, cadastre-se aqui com o tipo Dono / sócio. Você pode cancelar o link a qualquer momento.">
      <details className="rounded-xl border border-mist-200 bg-white p-4" open={reps.length === 0}>
        <summary className="cursor-pointer text-sm font-semibold" data-testid="rep-new">Novo vendedor</summary>
        <div className="mt-4">
          <AdminForm action={saveRep} submitLabel="Cadastrar vendedor"><RepFields /></AdminForm>
        </div>
      </details>
      {reps.length === 0 ? (
        <p className="rounded-xl border border-dashed border-mist-200 bg-white px-6 py-12 text-center text-graphite-600">Nenhum vendedor cadastrado.</p>
      ) : (
        <div className="space-y-3" data-testid="rep-list">
          {reps.map((r) => {
            const valid = r.token_hash && r.token_expires_at && new Date(r.token_expires_at).getTime() > now;
            const expired = r.token_hash && !valid;
            return (
              <section key={r.id} className="space-y-3 rounded-xl border border-mist-200 bg-white p-4" data-testid={`rep-${r.id}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-semibold">{r.name}</h2>
                    <p className="text-sm text-graphite-500">{r.phone || "Sem telefone"}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {r.is_owner && <Badge tone="brand">Dono</Badge>}
                    {!r.active && <Badge tone="bad">Desativado</Badge>}
                    {valid ? <Badge tone="ok">Link válido até {fmtDateShort(r.token_expires_at!, "pt")}</Badge> : expired ? <Badge tone="warn">Link vencido</Badge> : <Badge>Sem link</Badge>}
                  </div>
                </div>
                {r.active && <RepLinkForm id={r.id} phone={r.phone} hasLink={!!valid} />}
                <div className="flex flex-wrap items-center gap-2 border-t border-mist-200 pt-3">
                  <a href={`/comercial?rep=${r.id}`} className="text-sm font-medium text-brand underline">Ver agenda</a>
                  {r.token_hash && <ConfirmAction label="Cancelar link" confirmLabel="Confirmar: cancelar link" danger action={revokeRepLinkById.bind(null, r.id)} />}
                </div>
                <details>
                  <summary className="cursor-pointer text-sm text-graphite-600">Editar dados</summary>
                  <div className="mt-3"><AdminForm action={saveRep} submitLabel="Salvar"><RepFields r={r} /></AdminForm></div>
                </details>
              </section>
            );
          })}
        </div>
      )}
    </AdminPage>
  );
}
