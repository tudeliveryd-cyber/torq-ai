import { AdminPage, Badge } from "@/components/admin/ui";
import { AdminForm } from "@/components/admin/forms";
import { Field, Input, Select } from "@/components/ui/field";
import { requireSales } from "@/lib/sales-auth";
import { saveProduct } from "@/app/actions/sales";
import type { SalesProduct } from "@/lib/sales";
import { deckForProduct } from "@/lib/presentations";
import { CONNECTORS, CONNECTOR_LABEL } from "@/lib/connectors/types";

export const metadata = { title: "Sistemas para apresentar" };
export const dynamic = "force-dynamic";

function ProductFields({ p }: { p?: SalesProduct }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {p && <input type="hidden" name="id" value={p.id} />}
      <Field label="Nome do sistema"><Input name="name" defaultValue={p?.name} required minLength={2} maxLength={80} /></Field>
      <Field label="Link do material (opcional)" hint="Site, vídeo ou PDF. Precisa começar com https://">
        <Input name="link" type="url" defaultValue={p?.link ?? ""} maxLength={500} placeholder="https://" />
      </Field>
      <div className="sm:col-span-2"><Field label="O que destacar"><Input name="description" defaultValue={p?.description ?? ""} maxLength={300} /></Field></div>
      <Field label="Clientes vêm de" hint="Liga este sistema ao cadastro de clientes dele, para os clientes aparecerem sozinhos em Clientes.">
        <Select name="connector" defaultValue={(p as (SalesProduct & { connector?: string | null }) | undefined)?.connector ?? ""}>
          <option value="">Nenhum (só apresentar)</option>
          {CONNECTORS.map((c) => <option key={c} value={c}>{CONNECTOR_LABEL[c]}</option>)}
        </Select>
      </Field>
      <Field label="Ordem"><Input name="sort" type="number" min={0} max={999} defaultValue={p?.sort ?? 0} /></Field>
      <Field label="Situação">
        <Select name="active" defaultValue={p && !p.active ? "off" : "on"}>
          <option value="on">Ativo</option>
          <option value="off">Oculto</option>
        </Select>
      </Field>
    </div>
  );
}

export default async function SalesProducts() {
  const { supabase } = await requireSales();
  const { data } = await supabase.from("sales_products").select("*").order("sort").order("name");
  const items = (data ?? []) as SalesProduct[];
  return (
    <AdminPage title="Sistemas para apresentar" subtitle="O que o vendedor mostra em cada visita. Aparece para ele com o link do material.">
      <details className="rounded-xl border border-mist-200 bg-white p-4" open={items.length === 0}>
        <summary className="cursor-pointer text-sm font-semibold" data-testid="product-new">Novo sistema</summary>
        <div className="mt-4"><AdminForm action={saveProduct} submitLabel="Cadastrar sistema"><ProductFields /></AdminForm></div>
      </details>
      <div className="space-y-3" data-testid="product-list">
        {items.map((p) => (
          <details key={p.id} className="rounded-xl border border-mist-200 bg-white p-4">
            <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
              <span className="font-semibold">{p.name}</span>
              <span className="flex gap-1">{p.demo && <Badge tone="warn">Exemplo</Badge>}{!p.active && <Badge>Oculto</Badge>}</span>
            </summary>
            {p.description && <p className="mt-2 text-sm text-graphite-600">{p.description}</p>}
            {deckForProduct(p.name) ? (
              <p className="mt-2 text-sm text-emerald-800">Apresentação pronta ligada automaticamente. <a href={`/presentacion/${deckForProduct(p.name)!.slug}`} target="_blank" rel="noopener noreferrer" className="underline">Ver</a></p>
            ) : (
              <p className="mt-2 text-sm text-graphite-500">Sem apresentação pronta: cole um link de material, se tiver.</p>
            )}
            <div className="mt-3"><AdminForm action={saveProduct} submitLabel="Salvar"><ProductFields p={p} /></AdminForm></div>
          </details>
        ))}
      </div>
    </AdminPage>
  );
}
