import { notFound } from "next/navigation";
import { ExternalLink, MapPin, Phone } from "lucide-react";
import Link from "@/components/app/app-link";
import { AdminPage, Badge } from "@/components/admin/ui";
import { ConfirmAction } from "@/components/admin/forms";
import { VisitForm } from "@/components/admin/sales-forms";
import { requireSales } from "@/lib/sales-auth";
import { asuncionParts, isAlive, isAttended, mapsLink, todayAsuncion, type SalesProduct, type SalesVisit, type SalesVisitVersion, type Stage } from "@/lib/sales";
import { chainDates, logsOf } from "@/lib/sales-data";
import { ACTION, INTEREST, KIND, STAGE, STATUS, changedText, stageTone, fmtDateShort, fmtDateTime, fmtGs, interestTone, statusTone } from "@/lib/sales-labels";
import { cancelVisitById } from "@/app/actions/sales";
import { CustomRequestForm } from "@/components/sales/custom-request-form";
import { DeleteVisitButton, RestoreVisitButton, UndoVisitButton } from "@/components/admin/sales-visit-actions";

export const metadata = { title: "Visita" };
export const dynamic = "force-dynamic";

export default async function VisitDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await requireSales();
  const { data: row } = await supabase.from("sales_visits").select("*").eq("id", id).maybeSingle();
  if (!row) notFound();
  const v = row as SalesVisit;
  const root = v.root_id ?? v.id;
  const { data: deal } = v.deal_id ? await supabase.from("sales_deals").select("id, stage").eq("id", v.deal_id).maybeSingle() : { data: null };
  const [{ data: chainRows }, { data: reps }, { data: products }, { data: verRows }] = await Promise.all([
    v.deal_id ? supabase.from("sales_visits").select("*").eq("deal_id", v.deal_id).order("scheduled_at") : supabase.from("sales_visits").select("*").or(`id.eq.${root},root_id.eq.${root}`).order("scheduled_at"),
    supabase.from("sales_reps").select("id, name").order("name"),
    supabase.from("sales_products").select("*").order("sort").order("name"),
    // Migração 29: alterações guardadas (sem a migração, a lista fica vazia)
    supabase.from("sales_visit_versions").select("*").eq("visit_id", id).order("id", { ascending: false }).limit(50),
  ]);
  // Excluídas saem do histórico, menos as já realizadas (e a própria visita aberta)
  const chain = ((chainRows ?? []) as SalesVisit[]).filter((c) => c.id === v.id || isAlive(c) || isAttended(c)).sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));
  const versions = (verRows ?? []) as SalesVisitVersion[];
  const undoable = versions.find((x) => !x.undone_at && !x.by_undo);
  const logs = await logsOf(chain.map((c) => c.id));
  // Migração 35: pedidos de sistema personalizado desta visita
  const { data: customRows } = await supabase.from("sales_custom_requests").select("id, status").eq("visit_id", v.id).is("deleted_at", null);
  const customCount = (customRows ?? []).length;
  const dates = chainDates(chain.filter(isAlive));
  const repName = new Map(((reps ?? []) as { id: string; name: string }[]).map((r) => [r.id, r.name]));
  const prods = (products ?? []) as SalesProduct[];
  const parts = asuncionParts(v.scheduled_at);
  const map = v.address || v.maps_url ? mapsLink(v) : null;
  return (
    <AdminPage
      title={v.business_name}
      subtitle={`${KIND.pt[v.kind]} · ${fmtDateTime(v.scheduled_at, "pt")} · ${repName.get(v.rep_id) ?? "Vendedor removido"}`}
      actions={<Link href="/comercial" className="text-sm font-medium text-brand underline">Voltar para a agenda</Link>}
    >
      {v.deleted_at && (
        <section className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 sm:flex-row sm:items-center sm:justify-between" data-testid="visit-deleted">
          <div className="text-sm text-red-900">
            <p className="font-semibold">Excluída da agenda em {fmtDateTime(v.deleted_at, "pt")}{v.deleted_by ? ` por ${v.deleted_by}` : ""}</p>
            {v.delete_reason && <p className="mt-0.5">Motivo: {v.delete_reason}</p>}
            {v.status === "done" && <p className="mt-0.5">Como já foi realizada, continua no histórico e no relatório.</p>}
          </div>
          <RestoreVisitButton id={v.id} />
        </section>
      )}
      <div className="flex flex-wrap gap-1.5">
        <Badge tone={statusTone(v.status)}>{STATUS.pt[v.status]}</Badge>
        {v.unscheduled && <Badge tone="brand">Visita extra (sem agendamento)</Badge>}
        {v.amount ? <Badge tone="ok">Valor: {fmtGs(Number(v.amount))}</Badge> : null}
        {v.parent_id && <Badge tone="brand">Retorno</Badge>}
        {v.interest && <Badge tone={interestTone(v.interest)}>Interesse: {INTEREST.pt[v.interest]}</Badge>}
        {v.did_demo && <Badge>Demonstração</Badge>}
        {v.sent_proposal && <Badge>Proposta enviada</Badge>}
      </div>
      {deal && (
        <Link href={`/comercial/negocio/${deal.id}`} className="flex items-center justify-between rounded-xl border border-mist-200 bg-white p-4" data-testid="visit-deal-link">
          <span className="text-sm text-graphite-600">Etapa do negócio</span>
          <span className="flex items-center gap-2"><Badge tone={stageTone(deal.stage)}>{STAGE.pt[deal.stage as Stage]}</Badge><span className="text-sm font-medium text-brand underline">Abrir negócio</span></span>
        </Link>
      )}

      <div className="grid gap-3 sm:grid-cols-2" data-testid="admin-chain-dates">
        <div className="rounded-xl border border-mist-200 bg-white p-4">
          <p className="text-xs uppercase tracking-wide text-graphite-500">Último contato</p>
          <p className="mt-1 font-semibold">{dates.last ? fmtDateShort(dates.last, "pt") : "Ainda nenhum"}</p>
        </div>
        <div className="rounded-xl border border-mist-200 bg-white p-4">
          <p className="text-xs uppercase tracking-wide text-graphite-500">Próximo contato</p>
          <p className="mt-1 font-semibold">{dates.next ? fmtDateTime(dates.next, "pt") : "Nada agendado"}</p>
        </div>
      </div>

      {(v.result_notes || v.reported_at) && (
        <section className="rounded-xl border border-mist-200 bg-white p-4" data-testid="admin-result">
          <h2 className="text-sm font-semibold">Resultado informado pelo vendedor</h2>
          {v.result_notes && <p className="mt-2 whitespace-pre-wrap text-[15px]">{v.result_notes}</p>}
          {v.reported_at && <p className="mt-2 text-xs text-graphite-500">Enviado em {fmtDateTime(v.reported_at, "pt")}</p>}
        </section>
      )}

      <section className="flex flex-wrap gap-2">
        {map && (
          <a href={map} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-2 rounded-lg border border-mist-200 bg-white px-3.5 text-sm font-medium">
            <MapPin className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Mapa
          </a>
        )}
        {v.contact_phone && (
          <a href={`tel:${v.contact_phone.replace(/[^\d+]/g, "")}`} className="inline-flex h-10 items-center gap-2 rounded-lg border border-mist-200 bg-white px-3.5 text-sm font-medium">
            <Phone className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> {v.contact_phone}
          </a>
        )}
      </section>

      <section className="space-y-3 rounded-xl border border-mist-200 bg-white p-4" data-testid="admin-history">
        <h2 className="text-sm font-semibold">Histórico com este cliente</h2>
        <ol className="space-y-3">
          {chain.map((c) => (
            <li key={c.id} className={c.id === v.id ? "rounded-lg bg-mist/50 p-3" : "rounded-lg border border-mist-200 p-3"}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Link href={`/comercial/visita/${c.id}`} className="font-medium underline-offset-2 hover:underline">
                  {KIND.pt[c.kind]} · {fmtDateTime(c.scheduled_at, "pt")}
                </Link>
                <div className="flex flex-wrap gap-1.5">
                  <Badge tone={statusTone(c.status)}>{STATUS.pt[c.status]}</Badge>
                  {c.unscheduled && <Badge tone="brand">Extra</Badge>}
                  {c.deleted_at && <Badge tone="bad">Excluída da agenda</Badge>}
                  {c.interest && <Badge tone={interestTone(c.interest)}>{INTEREST.pt[c.interest]}</Badge>}
                </div>
              </div>
              {c.instructions && <p className="mt-1 text-sm text-graphite-600">{c.unscheduled ? "Observações" : "Motivo/orientação"}: {c.instructions}</p>}
              {c.result_notes && <p className="mt-1 whitespace-pre-wrap text-sm">{c.result_notes}</p>}
              <ul className="mt-2 space-y-0.5 text-xs text-graphite-500">
                {logs.filter((l) => l.visit_id === c.id).map((l) => (
                  <li key={l.id}>
                    {fmtDateTime(l.created_at, "pt")} · {l.actor_name ?? (l.actor === "rep" ? "Vendedor" : "Escritório")} · {ACTION.pt[l.action as keyof typeof ACTION.pt] ?? l.action}
                    {l.detail ? ` — ${l.detail}` : ""}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </section>

      <section className="space-y-3 rounded-xl border border-mist-200 bg-white p-4" data-testid="visit-changes">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Alterações desta visita</h2>
          {!v.deleted_at && <DeleteVisitButton id={v.id} done={v.status === "done"} />}
        </div>
        {versions.length ? (
          <ul className="space-y-1 text-xs text-graphite-600">
            {versions.slice(0, 10).map((x) => (
              <li key={x.id} className={x.undone_at ? "line-through decoration-graphite-500/50" : undefined}>
                {fmtDateTime(x.created_at, "pt")} · {x.by_undo ? "Desfazer" : "Mudou"}: {changedText(x.changed, x.snapshot)}
                {x.undone_at ? " (desfeita)" : ""}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-graphite-500">Nenhuma alteração ainda. Cada mudança fica guardada aqui e pode ser desfeita.</p>
        )}
        {undoable && <UndoVisitButton id={v.id} what={`${changedText(undoable.changed, undoable.snapshot)} (${fmtDateTime(undoable.created_at, "pt")})`} />}
      </section>

      {v.status === "scheduled" && !v.deleted_at ? (
        <section className="space-y-3 rounded-xl border border-mist-200 bg-white p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Editar ou reagendar</h2>
            <ConfirmAction label="Cancelar visita" confirmLabel="Confirmar cancelamento" danger action={cancelVisitById.bind(null, v.id)} />
          </div>
          <VisitForm
            reps={(reps ?? []) as { id: string; name: string }[]}
            products={prods.filter((p) => p.active || v.product_ids.includes(p.id))}
            today={todayAsuncion()}
            d={{ id: v.id, rep_id: v.rep_id, kind: v.kind, business_name: v.business_name, contact_name: v.contact_name ?? "", contact_phone: v.contact_phone ?? "", address: v.address ?? "", city: v.city ?? "", maps_url: v.maps_url ?? "", date: parts.date, time: parts.time, product_ids: v.product_ids, instructions: v.instructions ?? "" }}
          />
        </section>
      ) : (
        prods.some((p) => v.product_ids.includes(p.id)) && (
          <p className="flex flex-wrap items-center gap-2 text-sm text-graphite-600">
            Apresentado: {prods.filter((p) => v.product_ids.includes(p.id)).map((p) => p.link ? (
              <a key={p.id} href={p.link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline">{p.name}<ExternalLink className="h-3 w-3" aria-hidden="true" /></a>
            ) : <span key={p.id}>{p.name}</span>)}
          </p>
        )
      )}
      <details className="rounded-xl border border-mist-200 bg-white" data-testid="visit-custom">
        <summary className="flex min-h-[52px] cursor-pointer list-none items-center justify-between gap-2 px-4 font-semibold [&::-webkit-details-marker]:hidden">
          Sistema personalizado
          {customCount > 0 && <Link href="/comercial/personalizados" className="text-sm font-medium text-brand underline">{customCount} pedido{customCount > 1 ? "s" : ""}</Link>}
        </summary>
        <div className="border-t border-mist-200 p-4 sm:p-6">
          <CustomRequestForm hidden={{ visit_id: v.id, ...(v.deal_id ? { deal_id: v.deal_id } : {}) }} defaults={{ business_name: v.business_name, contact_name: v.contact_name ?? "", contact_phone: v.contact_phone ?? "" }} />
        </div>
      </details>
    </AdminPage>
  );
}
