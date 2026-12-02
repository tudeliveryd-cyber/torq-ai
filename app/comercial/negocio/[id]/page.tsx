import { notFound } from "next/navigation";
import { BadgeCheck, Plus } from "lucide-react";
import Link from "@/components/app/app-link";
import { AdminPage, Badge } from "@/components/admin/ui";
import { AdminForm } from "@/components/admin/forms";
import { DealStageForm } from "@/components/admin/sales-forms";
import { Field, Input, Select } from "@/components/ui/field";
import { requireSales } from "@/lib/sales-auth";
import { saveDeal } from "@/app/actions/sales";
import { isAlive, isAttended, todayAsuncion, type SalesDeal, type SalesDealLog, type SalesProduct, type SalesVisit } from "@/lib/sales";
import { INTEREST, KIND, STAGE, STATUS, fmtDateShort, fmtDateTime, fmtGs, interestTone, stageTone, statusTone } from "@/lib/sales-labels";

export const metadata = { title: "Negócio" };
export const dynamic = "force-dynamic";

export default async function DealPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await requireSales();
  const { data: row } = await supabase.from("sales_deals").select("*").eq("id", id).maybeSingle();
  if (!row) notFound();
  const d = row as SalesDeal;
  const [{ data: vs }, { data: logs }, { data: reps }, { data: prods }, { data: client }] = await Promise.all([
    supabase.from("sales_visits").select("*").eq("deal_id", id).order("scheduled_at"),
    supabase.from("sales_deal_log").select("*").eq("deal_id", id).order("created_at"),
    supabase.from("sales_reps").select("id, name").order("name"),
    supabase.from("sales_products").select("*").order("sort").order("name"),
    supabase.from("sales_clients").select("id, due_day, amount, status").eq("deal_id", id).maybeSingle(),
  ]);
  // Excluídas saem da agenda; as já realizadas continuam no histórico (migração 29)
  const all = (vs ?? []) as SalesVisit[];
  const visits = all.filter(isAlive);
  const shown = all.filter((v) => isAlive(v) || isAttended(v));
  const history = (logs ?? []) as SalesDealLog[];
  const repList = (reps ?? []) as { id: string; name: string }[];
  const products = (prods ?? []) as SalesProduct[];
  const repName = new Map(repList.map((r) => [r.id, r.name]));
  const next = visits.find((v) => v.status === "scheduled");
  const last = [...visits].reverse().find((v) => v.status === "done");
  return (
    <AdminPage
      title={d.business_name}
      subtitle={[repName.get(d.rep_id ?? "") ?? "Sem vendedor", d.city, `no funil desde ${fmtDateShort(d.created_at, "pt")}`].filter(Boolean).join(" · ")}
      actions={<Link href="/comercial/funil" className="text-sm font-medium text-brand underline">Voltar ao funil</Link>}
    >
      <div className="flex flex-wrap gap-1.5" data-testid="deal-badges">
        <Badge tone={stageTone(d.stage)}>{STAGE.pt[d.stage]}</Badge>
        {d.demo_at && <Badge>Demonstração {fmtDateShort(d.demo_at, "pt")}</Badge>}
        {d.proposal_at && <Badge>Proposta enviada {fmtDateShort(d.proposal_at, "pt")}</Badge>}
        {d.demo && <Badge tone="warn">Dados de exemplo</Badge>}
      </div>

      {d.stage === "won" && (
        <section className="rounded-xl border border-emerald-600/40 bg-emerald-50 p-4" data-testid="deal-won">
          <p className="flex items-center gap-2 font-semibold text-emerald-900"><BadgeCheck className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />Venda concretada</p>
          <dl className="mt-2 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            <div><dt className="text-emerald-900/70">Data</dt><dd className="font-medium">{d.won_at ? fmtDateShort(d.won_at, "pt") : "—"}</dd></div>
            <div><dt className="text-emerald-900/70">Vendedor</dt><dd className="font-medium">{repName.get(d.won_rep_id ?? d.rep_id ?? "") ?? "—"}</dd></div>
            <div><dt className="text-emerald-900/70">Plano</dt><dd className="font-medium">{[products.find((p) => p.id === d.won_product_id)?.name, d.won_plan].filter(Boolean).join(" · ") || "—"}</dd></div>
            <div><dt className="text-emerald-900/70">Valor</dt><dd className="font-medium">{d.won_amount ? fmtGs(Number(d.won_amount)) : "—"}</dd></div>
          </dl>
          <p className="mt-2 text-sm font-medium text-emerald-900" data-testid="deal-install">
            {d.installed_at
              ? `Instalação feita em ${fmtDateShort(d.installed_at, "pt")}.`
              : visits.find((v) => v.kind === "install" && v.status === "scheduled")
                ? `Instalação agendada para ${fmtDateTime(visits.find((v) => v.kind === "install" && v.status === "scheduled")!.scheduled_at, "pt")}.`
                : "Instalação ainda não agendada: use Nova atividade → Instalação."}
          </p>
          {client ? (
            <p className="mt-2 text-sm text-emerald-900">Na tabela de clientes: vence todo dia {client.due_day}. <Link href="/comercial/clientes" className="underline">Ver vencimentos</Link></p>
          ) : null}
        </section>
      )}
      {d.stage === "lost" && (
        <section className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900" data-testid="deal-lost">
          <p className="font-semibold">Perdido em {d.lost_at ? fmtDateShort(d.lost_at, "pt") : "—"}</p>
          <p className="mt-1">Motivo: {d.lost_reason}</p>
        </section>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-mist-200 bg-white p-4"><p className="text-xs uppercase tracking-wide text-graphite-500">Último contato</p><p className="mt-1 font-semibold">{last ? fmtDateShort(last.reported_at ?? last.scheduled_at, "pt") : "Ainda nenhum"}</p></div>
        <div className="rounded-xl border border-mist-200 bg-white p-4"><p className="text-xs uppercase tracking-wide text-graphite-500">Próximo contato</p><p className="mt-1 font-semibold">{next ? fmtDateTime(next.scheduled_at, "pt") : "Nada agendado"}</p></div>
      </div>

      <section className="space-y-3 rounded-xl border border-mist-200 bg-white p-4 sm:p-6">
        <h2 className="text-sm font-semibold">Atualizar etapa</h2>
        <DealStageForm dealId={d.id} current={d.stage} products={products.filter((p) => p.active).map((p) => ({ id: p.id, name: p.name }))} minDate={todayAsuncion()} />
      </section>

      <section className="space-y-3 rounded-xl border border-mist-200 bg-white p-4" data-testid="deal-activities">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Visitas e contatos</h2>
          <Link href={`/comercial/visita/nova?deal=${d.id}`} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-mist-200 px-3 text-sm font-medium" data-testid="deal-new-visit">
            <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Nova atividade
          </Link>
        </div>
        <ol className="space-y-2">
          {shown.map((v) => (
            <li key={v.id}>
              <Link href={`/comercial/visita/${v.id}`} className="block rounded-lg border border-mist-200 p-3 hover:border-graphite-500">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{KIND.pt[v.kind]} · {fmtDateTime(v.scheduled_at, "pt")}</span>
                  <span className="flex flex-wrap gap-1">
                    <Badge tone={statusTone(v.status)}>{STATUS.pt[v.status]}</Badge>
                    {v.interest && <Badge tone={interestTone(v.interest)}>{INTEREST.pt[v.interest]}</Badge>}
                    {v.did_demo && <Badge>Demonstração</Badge>}
                    {v.sent_proposal && <Badge>Proposta</Badge>}
                    {v.unscheduled && <Badge tone="brand">Extra</Badge>}
                    {v.amount ? <Badge tone="ok">{fmtGs(Number(v.amount))}</Badge> : null}
                    {v.deleted_at && <Badge tone="bad">Excluída da agenda</Badge>}
                  </span>
                </div>
                {v.instructions && <p className="mt-1 text-sm text-graphite-600">{v.instructions}</p>}
                {v.result_notes && <p className="mt-1 whitespace-pre-wrap text-sm">{v.result_notes}</p>}
              </Link>
            </li>
          ))}
          {!shown.length && <li className="text-sm text-graphite-500">Nenhuma atividade.</li>}
        </ol>
      </section>

      <section className="space-y-2 rounded-xl border border-mist-200 bg-white p-4" data-testid="deal-history">
        <h2 className="text-sm font-semibold">Histórico do negócio</h2>
        <ul className="space-y-1.5 text-sm">
          {history.map((l) => (
            <li key={l.id} className="flex gap-2">
              <span className="shrink-0 tabular-nums text-graphite-500">{fmtDateTime(l.created_at, "pt")}</span>
              <span>
                <span className="text-graphite-500">{l.actor_name ?? (l.actor === "rep" ? "Vendedor" : "Escritório")}:</span>{" "}
                {l.to_stage ? <b>{l.detail}</b> : l.detail}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <details className="rounded-xl border border-mist-200 bg-white p-4">
        <summary className="cursor-pointer text-sm font-semibold">Dados da empresa e vendedor responsável</summary>
        <div className="mt-4">
          <AdminForm action={saveDeal} submitLabel="Salvar dados">
            <input type="hidden" name="id" value={d.id} />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Empresa"><Input name="business_name" defaultValue={d.business_name} required minLength={2} maxLength={160} /></Field>
              <Field label="Vendedor responsável">
                <Select name="rep_id" defaultValue={d.rep_id ?? ""}>
                  <option value="">Sem vendedor</option>
                  {repList.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </Select>
              </Field>
              <Field label="Contato"><Input name="contact_name" defaultValue={d.contact_name ?? ""} maxLength={120} /></Field>
              <Field label="Telefone"><Input name="contact_phone" type="tel" defaultValue={d.contact_phone ?? ""} maxLength={30} /></Field>
              <Field label="Endereço"><Input name="address" defaultValue={d.address ?? ""} maxLength={240} /></Field>
              <Field label="Cidade"><Input name="city" defaultValue={d.city ?? ""} maxLength={80} /></Field>
              <Field label="Link do mapa"><Input name="maps_url" type="url" defaultValue={d.maps_url ?? ""} maxLength={500} /></Field>
              <Field label="Observações gerais"><Input name="notes" defaultValue={d.notes ?? ""} maxLength={2000} /></Field>
            </div>
          </AdminForm>
        </div>
      </details>
    </AdminPage>
  );
}
