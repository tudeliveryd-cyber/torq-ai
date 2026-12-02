import clsx from "clsx";
import { FileText, Plus, RotateCcw, Sparkles, Trash2 } from "lucide-react";
import Link from "@/components/app/app-link";
import { AdminPage, Badge, Stat } from "@/components/admin/ui";
import { CustomRequestForm } from "@/components/sales/custom-request-form";
import { CustomAddPhotos, CustomQuoteForm, CustomReportButton, CustomShareLink, CustomSpecUpload } from "@/components/admin/sales-custom";
import { requireSales } from "@/lib/sales-auth";
import { CUSTOM_STATUS, customTone, fmtDateTime, fmtGs } from "@/lib/sales-labels";
import { deleteCustomRequest, removeCustomPhoto, removeCustomSpec, type QuoteItem } from "@/app/actions/sales-custom";
import type { CustomReport } from "@/lib/ai/custom-report";

export const metadata = { title: "Sistemas personalizados" };
export const dynamic = "force-dynamic";
// A IA lê o PDF e monta o relatório: pode levar mais de 10 segundos
export const maxDuration = 120;

const COMPLEXITY: Record<string, string> = { low: "Baixa", medium: "Média", high: "Alta" };

interface Req {
  id: string; business_name: string; contact_name: string | null; contact_phone: string | null; description: string; status: string;
  quote_amount: number | null; quote_notes: string | null; visit_id: string | null; task_id: string | null; deal_id: string | null;
  author_name: string | null; deleted_at: string | null; created_at: string;
  quote_days?: number | null; share_hash?: string | null; share_expires_at?: string | null;
  client_decision?: string | null; client_decided_at?: string | null; client_name?: string | null; client_comment?: string | null;
  spec_path?: string | null; spec_name?: string | null; spec_size?: number | null; ai_report?: CustomReport | null; ai_report_at?: string | null; quote_items?: QuoteItem[] | null;
}

export default async function CustomRequests({ searchParams }: { searchParams: Promise<{ st?: string }> }) {
  const { supabase } = await requireSales("/comercial/personalizados");
  const sp = await searchParams;
  const st = Object.keys(CUSTOM_STATUS).includes(sp.st ?? "") ? sp.st! : "";
  const { data, error } = await supabase.from("sales_custom_requests").select("*").order("created_at", { ascending: false }).limit(500);
  const all = (data ?? []) as Req[];
  const alive = all.filter((r) => !r.deleted_at);
  const deleted = all.filter((r) => r.deleted_at);
  const list = st ? alive.filter((r) => r.status === st) : alive;
  const ids = list.map((r) => r.id);
  const { data: photoRows } = ids.length ? await supabase.from("sales_custom_request_photos").select("id, request_id, storage_path").in("request_id", ids).order("created_at") : { data: [] };
  const photos = (photoRows ?? []) as { id: number; request_id: string; storage_path: string }[];
  const specs = list.map((r) => r.spec_path).filter(Boolean) as string[];
  const { data: signed } = photos.length || specs.length ? await supabase.storage.from("sales-custom").createSignedUrls([...photos.map((p) => p.storage_path), ...specs], 3600) : { data: [] };
  const url = new Map((signed ?? []).filter((s) => s.signedUrl && s.path).map((s) => [s.path!, s.signedUrl]));
  const open = alive.filter((r) => r.status === "new" || r.status === "analyzing").length;
  const quoted = alive.filter((r) => r.status === "quoted");

  return (
    <AdminPage title="Sistemas personalizados" subtitle="O que cada cliente quer, com fotos, para analisar e fazer o orçamento.">
      {error && <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" data-testid="custom-migration">Falta rodar a migração 35 no Supabase.</p>}
      {!error && (
        <details className="rounded-xl border border-mist-200 bg-white" data-testid="custom-new">
          <summary className="flex min-h-[52px] cursor-pointer list-none items-center gap-2 px-4 font-semibold text-brand [&::-webkit-details-marker]:hidden">
            <Plus className="h-5 w-5" strokeWidth={2} aria-hidden="true" /> Novo pedido
          </summary>
          <div className="border-t border-mist-200 p-4 sm:p-6"><CustomRequestForm /></div>
        </details>
      )}
      <section className="grid grid-cols-3 gap-3">
        <Stat label="Para analisar" value={open} tone={open ? "warn" : undefined} />
        <Stat label="Orçados" value={quoted.length} hint={quoted.length ? fmtGs(quoted.reduce((s, r) => s + Number(r.quote_amount ?? 0), 0)) : undefined} />
        <Stat label="Fechados" value={alive.filter((r) => r.status === "won").length} />
      </section>
      <div className="flex flex-wrap gap-1.5" data-testid="custom-filter">
        {[["", "Todos"], ...Object.entries(CUSTOM_STATUS)].map(([k, l]) => (
          <Link key={k} href={k ? `/comercial/personalizados?st=${k}` : "/comercial/personalizados"} className={clsx("flex min-h-[38px] items-center rounded-lg px-3 text-sm font-semibold", st === k ? "bg-graphite text-white" : "bg-white text-graphite-600")}>{l}</Link>
        ))}
      </div>
      {list.length === 0 ? (
        <p className="rounded-xl border border-dashed border-mist-200 bg-white px-6 py-12 text-center text-graphite-600">Nenhum pedido{st ? " nesta situação" : " ainda"}.</p>
      ) : (
        <div className="space-y-4" data-testid="custom-list">
          {list.map((r) => {
            const ph = photos.filter((p) => p.request_id === r.id);
            return (
              <article key={r.id} className="space-y-3 rounded-xl border border-mist-200 bg-white p-4 sm:p-5" data-testid="custom-card">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-semibold">{r.business_name}</h2>
                    <p className="text-sm text-graphite-600">{[r.contact_name, r.contact_phone].filter(Boolean).join(" · ")}</p>
                    <p className="text-xs text-graphite-500">
                      {fmtDateTime(r.created_at, "pt")} · {r.author_name ?? "Equipe"}
                      {r.visit_id && <> · <Link href={`/comercial/visita/${r.visit_id}`} className="underline">ver visita</Link></>}
                      {r.task_id && " · da Minha agenda"}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <Badge tone={customTone(r.status)}>{CUSTOM_STATUS[r.status]}</Badge>
                    {r.quote_amount ? <Badge tone="ok">{fmtGs(Number(r.quote_amount))}</Badge> : null}
                  </div>
                </div>
                {r.client_decision && (
                  <div className={clsx("rounded-lg border px-3 py-2.5 text-sm", r.client_decision === "approved" ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-red-200 bg-red-50 text-red-900")} data-testid="custom-decision">
                    <p className="font-semibold">{r.client_decision === "approved" ? "Aprovado pelo cliente" : "Recusado pelo cliente"}{r.client_name ? ` · ${r.client_name}` : ""}{r.client_decided_at ? ` · ${fmtDateTime(r.client_decided_at, "pt")}` : ""}</p>
                    {r.client_comment && <p className="mt-1 whitespace-pre-line">{r.client_comment}</p>}
                  </div>
                )}
                {!r.client_decision && r.share_hash && r.share_expires_at && <p className="text-xs text-graphite-500" data-testid="custom-waiting">Link enviado ao cliente, aguardando resposta (vale até {fmtDateTime(r.share_expires_at, "pt").slice(0, 10)}).</p>}
                <p className="whitespace-pre-line rounded-lg bg-mist/60 px-3 py-2.5 text-[15px]" data-testid="custom-description-text">{r.description}</p>
                {ph.length > 0 && (
                  <div className="flex flex-wrap gap-2" data-testid="custom-photos">
                    {ph.map((p) => (
                      <div key={p.id} className="relative">
                        <a href={url.get(p.storage_path) ?? "#"} target="_blank" rel="noopener noreferrer" className="block h-24 w-24 overflow-hidden rounded-lg border border-mist-200">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={url.get(p.storage_path) ?? undefined} alt="Foto do pedido" className="h-full w-full object-cover" />
                        </a>
                        <form action={removeCustomPhoto} className="absolute right-0.5 top-0.5">
                          <input type="hidden" name="photo_id" value={p.id} />
                          <button className="flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-xs text-white" aria-label="Remover foto">×</button>
                        </form>
                      </div>
                    ))}
                  </div>
                )}
                {r.spec_path && (
                  <div className="flex items-center gap-2 rounded-lg border border-mist-200 px-3 py-2" data-testid="custom-spec">
                    <FileText className="h-5 w-5 shrink-0 text-brand" strokeWidth={1.75} aria-hidden="true" />
                    <a href={url.get(r.spec_path) ?? "#"} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate text-sm font-medium underline">{r.spec_name ?? "Especificações.pdf"}</a>
                    {r.spec_size ? <span className="shrink-0 text-xs text-graphite-500">{(r.spec_size / 1048576).toFixed(1)} MB</span> : null}
                    <form action={removeCustomSpec}>
                      <input type="hidden" name="request_id" value={r.id} />
                      <button className="flex h-7 w-7 items-center justify-center rounded-full text-graphite-500" aria-label="Remover PDF">×</button>
                    </form>
                  </div>
                )}
                <div className="flex flex-wrap items-start gap-2">
                  <CustomAddPhotos id={r.id} />
                  {"spec_path" in r && <CustomSpecUpload id={r.id} has={!!r.spec_path} />}
                </div>
                {r.ai_report ? (
                  <details className="rounded-lg border border-brand/20 bg-brand/[0.03]" data-testid="custom-report" open={!r.quote_items?.length}>
                    <summary className="flex min-h-[44px] cursor-pointer list-none items-center gap-2 px-3 text-sm font-semibold text-brand [&::-webkit-details-marker]:hidden">
                      <Sparkles className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Relatório do sistema
                      <span className="ml-auto text-xs font-normal text-graphite-500">Complexidade {COMPLEXITY[r.ai_report.complexity] ?? "—"}</span>
                    </summary>
                    <div className="space-y-3 border-t border-brand/10 p-3 text-[14px]">
                      <p>{r.ai_report.summary}</p>
                      {r.ai_report.goal && <Section title="Para que serve"><p>{r.ai_report.goal}</p></Section>}
                      {r.ai_report.users?.length > 0 && <Section title="Quem usa"><Bullets items={r.ai_report.users} /></Section>}
                      {r.ai_report.modules?.length > 0 && (
                        <Section title="Módulos">
                          <ul className="space-y-1.5">{r.ai_report.modules.map((m, k) => <li key={k}><b>{m.name}:</b> {m.description}</li>)}</ul>
                        </Section>
                      )}
                      {r.ai_report.quote_items?.some((i) => i.hours) && (
                        <p className="rounded-md bg-white px-2.5 py-1.5 text-[13px]" data-testid="custom-report-hours">Estimativa da IA: cerca de <b>{r.ai_report.quote_items.reduce((t, i) => t + (i.hours ?? 0), 0)} horas</b> de trabalho.</p>
                      )}
                      {r.ai_report.screens?.length > 0 && <Section title="Telas"><Bullets items={r.ai_report.screens} /></Section>}
                      {r.ai_report.integrations?.length > 0 && <Section title="Integrações"><Bullets items={r.ai_report.integrations} /></Section>}
                      {r.ai_report.open_questions?.length > 0 && <Section title="Perguntar ao cliente"><Bullets items={r.ai_report.open_questions} /></Section>}
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-brand/10 pt-2">
                        <span className="text-xs text-graphite-500">Gerado por IA{r.ai_report_at ? ` em ${fmtDateTime(r.ai_report_at, "pt")}` : ""}. Confira antes de orçar.</span>
                        <CustomReportButton id={r.id} has />
                      </div>
                    </div>
                  </details>
                ) : "ai_report" in r ? (
                  <CustomReportButton id={r.id} has={false} />
                ) : null}
                <details className="rounded-lg border border-mist-200">
                  <summary className="flex min-h-[44px] cursor-pointer list-none items-center px-3 text-sm font-semibold [&::-webkit-details-marker]:hidden" data-testid="custom-quote-open">Situação e orçamento</summary>
                  <div className="border-t border-mist-200 p-3">
                    <CustomQuoteForm id={r.id} status={r.status} amount={r.quote_amount ? Number(r.quote_amount) : null} notes={r.quote_notes} days={r.quote_days ?? null} items={r.quote_items ?? null} suggested={r.ai_report?.quote_items ?? null} />
                    <div className="mt-4 border-t border-mist-200 pt-3"><CustomShareLink id={r.id} hasLink={!!r.share_hash} canShare={!!r.quote_amount} /></div>
                    <form action={deleteCustomRequest} className="mt-3 border-t border-mist-200 pt-3">
                      <input type="hidden" name="id" value={r.id} />
                      <button className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-red-200 px-3 text-sm font-medium text-red-700" data-testid="custom-delete">
                        <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Excluir (dá para desfazer)
                      </button>
                    </form>
                  </div>
                </details>
              </article>
            );
          })}
        </div>
      )}
      {deleted.length > 0 && (
        <details className="rounded-xl border border-mist-200 bg-white">
          <summary className="flex min-h-[48px] cursor-pointer list-none items-center gap-2 px-4 text-sm font-medium text-graphite-600 [&::-webkit-details-marker]:hidden">
            <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Excluídos ({deleted.length})
          </summary>
          <div className="space-y-2 border-t border-mist-200 p-3">
            {deleted.map((r) => (
              <form key={r.id} action={deleteCustomRequest} className="flex items-center justify-between gap-3 rounded-lg bg-mist/50 px-3 py-2">
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="restore" value="1" />
                <span className="min-w-0 truncate text-sm">{r.business_name}</span>
                <button className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-mist-200 bg-white px-3 text-sm font-medium">
                  <RotateCcw className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Desfazer
                </button>
              </form>
            ))}
          </div>
        </details>
      )}
    </AdminPage>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-graphite-500">{title}</p>
      <div className="mt-1">{children}</div>
    </div>
  );
}
function Bullets({ items }: { items: string[] }) {
  return <ul className="list-disc space-y-0.5 pl-5">{items.map((x, k) => <li key={k}>{x}</li>)}</ul>;
}
