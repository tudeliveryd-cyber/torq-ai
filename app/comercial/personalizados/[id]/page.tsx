import clsx from "clsx";
import { notFound } from "next/navigation";
import { ArrowLeft, CheckCircle2, Clock, Download, Eye, FileText, History, MessageSquareWarning, Sparkles, Trash2, XCircle } from "lucide-react";
import Link from "@/components/app/app-link";
import { AdminPage, Badge } from "@/components/admin/ui";
import { CustomAddPhotos, CustomFileUpload, CustomLogo, ProposalTranslation, CustomReportButton, ProposalConvert, ProposalDataForm, ProposalEditor, ProposalFollowUp, ProposalShare } from "@/components/admin/sales-custom";
import { requireSales } from "@/lib/sales-auth";
import { CUSTOM_STATUS, STAGE, customTone, fmtDateTime } from "@/lib/sales-labels";
import { deleteCustomRequest, removeCustomFile, removeCustomPhoto } from "@/app/actions/sales-custom";
import { EVENT_LABEL, asList, fmtMoney, proposalCode, roundMoney, saleHourRate, type Currency, type ExtraItem, type ModuleInfo, type QuoteItem } from "@/lib/proposal";
import { AREA_LABEL, scenarioHours, type CustomReport } from "@/lib/ai/custom-report";
import { expireDue } from "@/lib/proposal-expire";

export const metadata = { title: "Proposta" };
export const dynamic = "force-dynamic";
// A IA lê os documentos e monta a análise: pode levar até 1 minuto
export const maxDuration = 120;

const CX: Record<string, string> = { low: "Baixa", medium: "Média", high: "Alta" };
const STEPS = [["draft", "Elaboração"], ["review", "Revisão"], ["sent", "Enviada"], ["viewed", "Visualizada"], ["approved", "Aprovada"], ["converted", "Projeto"]] as const;

export default async function ProposalPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { supabase } = await requireSales(`/comercial/personalizados/${id}`);
  await expireDue(supabase);
  const { data: r } = await supabase.from("sales_custom_requests").select("*").eq("id", id).maybeSingle();
  if (!r) notFound();
  const [{ data: files }, { data: photos }, { data: versions }, { data: events }, { data: deal }, { data: clients }, { data: deals }] = await Promise.all([
    supabase.from("sales_custom_request_files").select("id, storage_path, name, size, mime, created_at").eq("request_id", id).order("created_at"),
    supabase.from("sales_custom_request_photos").select("id, storage_path").eq("request_id", id).order("created_at"),
    supabase.from("sales_proposal_versions").select("version, total, sent_by, created_at, expires_at, views_count, first_viewed_at, last_viewed_at, decision, decided_at, decided_name, decided_doc, decided_role, decided_email, decided_comment").eq("request_id", id).order("version", { ascending: false }),
    supabase.from("sales_proposal_events").select("id, kind, detail, actor, version, created_at").eq("request_id", id).order("created_at", { ascending: false }).limit(200),
    r.deal_id ? supabase.from("sales_deals").select("id, business_name, stage, rep_id").eq("id", r.deal_id).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from("sales_clients").select("id, business_name").order("business_name").limit(500),
    supabase.from("sales_deals").select("id, business_name").order("updated_at", { ascending: false }).limit(300),
  ]);
  const fl = (files ?? []) as { id: number; storage_path: string; name: string | null; size: number | null; created_at: string }[];
  const ph = (photos ?? []) as { id: number; storage_path: string }[];
  const vs = (versions ?? []) as { version: number; total: number; sent_by: string | null; created_at: string; expires_at: string | null; views_count: number; first_viewed_at: string | null; last_viewed_at: string | null; decision: string | null; decided_at: string | null; decided_name: string | null; decided_doc: string | null; decided_role: string | null; decided_email: string | null; decided_comment: string | null }[];
  const ev = (events ?? []) as { id: number; kind: string; detail: string | null; actor: string | null; version: number | null; created_at: string }[];
  const paths = [...fl.map((f) => f.storage_path), ...ph.map((p) => p.storage_path)];
  const { data: signed } = paths.length ? await supabase.storage.from("sales-custom").createSignedUrls(paths, 3600) : { data: [] };
  const url = new Map((signed ?? []).filter((s) => s.signedUrl && s.path).map((s) => [s.path!, s.signedUrl]));
  const { currentLogo } = await import("@/lib/proposal-server");
  const logoPath = await currentLogo(supabase, id).catch(() => null);
  const { data: logoSigned } = logoPath ? await supabase.storage.from("sales-custom").createSignedUrl(logoPath, 3600) : { data: null };
  let trStatus: "ready" | "pending" | "failed" | "none" = "none";
  if (r.current_version) {
    const { data: lv } = await supabase.from("sales_proposal_versions").select("snapshot").eq("request_id", id).eq("version", r.current_version).maybeSingle();
    if (lv) {
      const { translationStatus } = await import("@/lib/proposal-server");
      const { adminClient } = await import("@/lib/supabase/admin");
      trStatus = await translationStatus(adminClient(), id, r.current_version, lv.snapshot).catch(() => "none" as const);
    }
  }
  const cur = (r.currency as Currency) ?? "PYG";
  const raw = (r.ai_report ?? null) as CustomReport | null;
  const rep = raw?.summary ? raw : null;
  const aiPending = !!raw?._job;
  const rate = saleHourRate(Number(r.cost_hour) || 0, Number(r.margin_pct ?? 40), cur);
  const latest = vs[0];
  const dirty = !!(r.sent_at && new Date(r.updated_at).getTime() - new Date(r.sent_at).getTime() > 5000 && ["negotiating", "changes", "review", "draft"].includes(r.status));
  const locked = ["approved", "converted"].includes(r.status);
  const step = STEPS.findIndex(([k]) => k === (r.status === "negotiating" || r.status === "changes" ? "viewed" : r.status));
  const code = proposalCode(r.proposal_no, r.created_at);

  return (
    <AdminPage title={r.project_name || r.business_name} subtitle={`${code}${r.project_name ? ` · ${r.business_name}` : ""}${r.contact_name ? ` · ${r.contact_name}` : ""}`}
      actions={<Link href="/comercial/personalizados" className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-mist-200 bg-white px-3 text-sm font-medium"><ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Propostas</Link>}>
      {/* Resumo */}
      <section className="rounded-2xl border border-mist-200 bg-white p-4 sm:p-5" data-testid="proposal-summary">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <Badge tone={customTone(r.status)}>{CUSTOM_STATUS[r.status] ?? r.status}</Badge>
            <p className="text-xs text-graphite-500">
              Criada em {fmtDateTime(r.created_at, "pt")} por {r.author_name ?? "Equipe"}
              {r.visit_id && <> · <Link href={`/comercial/visita/${r.visit_id}`} className="underline">visita de origem</Link></>}
              {r.task_id && " · da Minha agenda"}
              {deal && <> · negócio: {deal.business_name} ({STAGE.pt[deal.stage as keyof typeof STAGE.pt] ?? deal.stage})</>}
            </p>
          </div>
          <div className="text-right">
            <p className="h-display text-[26px] tabular-nums" data-testid="proposal-total">{r.quote_amount ? fmtMoney(Number(r.final_amount ?? r.quote_amount), cur) : "—"}</p>
            {r.original_amount && r.final_amount && Number(r.original_amount) !== Number(r.final_amount) ? <p className="text-xs text-graphite-500">Valor original {fmtMoney(Number(r.original_amount), cur)}</p> : null}
            {r.current_version ? <p className="text-xs text-graphite-500">Versão enviada: v{r.current_version}{r.sent_at ? ` em ${fmtDateTime(r.sent_at, "pt")}` : ""}</p> : null}
          </div>
        </div>
        <ol className="mt-4 grid grid-cols-6 gap-1" aria-label="Etapas">
          {STEPS.map(([k, l], i) => (
            <li key={k} className="text-center">
              <div className={clsx("h-1.5 rounded-full", i <= step && step >= 0 ? "bg-brand" : "bg-mist-200")} />
              <span className={clsx("mt-1 block text-[10px] sm:text-[11px]", i <= step && step >= 0 ? "font-semibold text-graphite" : "text-graphite-500")}>{l}</span>
            </li>
          ))}
        </ol>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-graphite-600">
          <span className="inline-flex items-center gap-1.5" data-testid="proposal-views"><Eye className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> {r.views_count ? `${r.views_count} visualizações · primeira ${fmtDateTime(r.first_viewed_at, "pt")} · última ${fmtDateTime(r.last_viewed_at, "pt")}` : r.current_version ? "Cliente ainda não abriu" : "Ainda não enviada"}</span>
          {r.share_expires_at && r.current_version ? <span className="inline-flex items-center gap-1.5"><Clock className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Link vale até {fmtDateTime(r.share_expires_at, "pt").slice(0, 10)}</span> : null}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <a href={`/comercial/personalizados/${id}/pdf`} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-mist-200 bg-white px-3 text-sm font-semibold" data-testid="proposal-pdf-draft"><Download className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> PDF (prévia do rascunho)</a>
          {latest && <a href={`/comercial/personalizados/${id}/pdf?v=${latest.version}`} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-mist-200 bg-white px-3 text-sm font-semibold" data-testid="proposal-pdf-sent"><FileText className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> PDF enviado (v{latest.version})</a>}
          {latest && <a href={`/comercial/personalizados/${id}/pdf?v=${latest.version}&lang=pt`} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-mist-200 bg-white px-3 text-sm font-semibold" data-testid="proposal-pdf-sent-pt"><FileText className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> PDF em português</a>}
          {latest && <div className="w-full"><ProposalTranslation id={id} status={trStatus} /></div>}
        </div>
      </section>

      {/* Resposta do cliente */}
      {r.client_decision && (
        <section className={clsx("rounded-2xl border p-4", r.client_decision === "approved" ? "border-emerald-200 bg-emerald-50" : r.client_decision === "changes" ? "border-amber-200 bg-amber-50" : "border-red-200 bg-red-50")} data-testid="custom-decision">
          <p className="flex items-center gap-2 font-semibold">
            {r.client_decision === "approved" ? <CheckCircle2 className="h-5 w-5 text-emerald-700" aria-hidden="true" /> : r.client_decision === "changes" ? <MessageSquareWarning className="h-5 w-5 text-amber-700" aria-hidden="true" /> : <XCircle className="h-5 w-5 text-red-700" aria-hidden="true" />}
            {r.client_decision === "approved" ? "Aprovada pelo cliente" : r.client_decision === "changes" ? "Cliente pediu alterações" : "Recusada pelo cliente"}
            {r.client_decided_at ? <span className="font-normal text-graphite-600">· {fmtDateTime(r.client_decided_at, "pt")}</span> : null}
          </p>
          <p className="mt-1 text-sm">{[r.client_name, r.client_doc ? `Doc. ${r.client_doc}` : null, r.client_role, r.client_email].filter(Boolean).join(" · ")}{r.accepted_version ? ` · versão v${r.accepted_version}` : ""}</p>
          {r.client_comment && <p className="mt-2 whitespace-pre-line rounded-lg bg-white/70 px-3 py-2 text-sm">{r.client_comment}</p>}
          {r.client_decision === "changes" && <p className="mt-2 text-xs text-amber-900">Ajuste a proposta abaixo, salve e envie a nova versão. A versão anterior fica guardada no histórico.</p>}
        </section>
      )}
      {r.status === "approved" && (
        <section className="rounded-2xl border border-emerald-200 bg-white p-4"><p className="mb-2 text-sm font-semibold">Próximo passo</p><ProposalConvert id={id} /></section>
      )}
      {r.status === "converted" && <p className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900" data-testid="custom-converted">Convertida em projeto em {fmtDateTime(r.converted_at, "pt")}{deal ? " · negócio marcado como fechado" : ""}. A tarefa de início está na Minha agenda.</p>}

      {/* 1. Documentos e IA */}
      <section className="space-y-3 rounded-2xl border border-mist-200 bg-white p-4 sm:p-5" data-testid="custom-card">
        <h2 className="font-semibold">1. Documentos e análise com IA</h2>
        <p className="whitespace-pre-line rounded-lg bg-mist/60 px-3 py-2.5 text-[15px]" data-testid="custom-description-text">{r.description}</p>
        {fl.length > 0 && (
          <ul className="space-y-1.5" data-testid="custom-files">
            {fl.map((f) => (
              <li key={f.id} className="flex items-center gap-2 rounded-lg border border-mist-200 px-3 py-2" data-testid="custom-spec">
                <FileText className="h-5 w-5 shrink-0 text-brand" strokeWidth={1.75} aria-hidden="true" />
                <a href={url.get(f.storage_path) ?? "#"} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate text-sm font-medium underline">{f.name ?? "documento"}</a>
                {f.size ? <span className="shrink-0 text-xs text-graphite-500">{(f.size / 1048576).toFixed(1)} MB</span> : null}
                <form action={removeCustomFile}><input type="hidden" name="file_id" value={f.id} /><button className="flex h-7 w-7 items-center justify-center rounded-full text-graphite-500" aria-label="Remover arquivo">×</button></form>
              </li>
            ))}
          </ul>
        )}
        {ph.length > 0 && (
          <div className="flex flex-wrap gap-2" data-testid="custom-photos">
            {ph.map((p) => (
              <div key={p.id} className="relative">
                <a href={url.get(p.storage_path) ?? "#"} target="_blank" rel="noopener noreferrer" className="block h-20 w-20 overflow-hidden rounded-lg border border-mist-200">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url.get(p.storage_path) ?? undefined} alt="Foto do pedido" className="h-full w-full object-cover" />
                </a>
                <form action={removeCustomPhoto} className="absolute right-0.5 top-0.5"><input type="hidden" name="photo_id" value={p.id} /><button className="flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-xs text-white" aria-label="Remover foto">×</button></form>
              </div>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-start gap-2">
          <CustomFileUpload id={id} />
          <CustomAddPhotos id={id} />
        </div>
        <CustomReportButton id={id} has={!!rep} pending={aiPending} />
        {rep && <Analysis rep={rep} rate={rate} cur={cur} at={r.ai_report_at} />}
      </section>

      {/* 2. Proposta */}
      <section className="space-y-3 rounded-2xl border border-mist-200 bg-white p-4 sm:p-5">
        <h2 className="font-semibold">2. Proposta: valores, condições e textos</h2>
        {locked && <p className="rounded-lg bg-emerald-50 px-3 py-2.5 text-sm text-emerald-900" data-testid="custom-locked">A v{r.accepted_version ?? r.current_version} foi aprovada pelo cliente. Os valores ficam travados para não mudar o que ele aceitou.</p>}
        {!locked && <CustomLogo id={id} url={logoSigned?.signedUrl ?? null} />}
        <fieldset disabled={locked} className="min-w-0 disabled:opacity-80">
        <ProposalEditor
          id={id} status={r.status} currency={cur} costHour={Number(r.cost_hour) || 0} marginPct={Number(r.margin_pct ?? 40)} otherCosts={Number(r.other_costs) || 0}
          items={asList<QuoteItem>(r.quote_items)} extras={asList<ExtraItem>(r.extras)} discountType={r.discount_type ?? null} discountValue={r.discount_value ? Number(r.discount_value) : null}
          days={r.quote_days ?? null} validDays={r.valid_days ?? 15} paymentTerms={r.payment_terms ?? null} includes={r.includes ?? null} excludes={r.excludes ?? null} notes={r.quote_notes ?? null}
          projectName={r.project_name ?? null} intro={r.intro ?? null} techSpec={r.tech_spec ?? null} technologies={r.technologies ?? null} modules={asList<ModuleInfo>(r.modules)}
          report={rep} scenario={r.scenario ?? null} amount={r.quote_amount ? Number(r.quote_amount) : null} sentVersion={r.current_version ?? 0}
        />
        </fieldset>
      </section>

      {/* 3. Envio */}
      {!locked && <section className="space-y-3 rounded-2xl border border-mist-200 bg-white p-4 sm:p-5">
        <h2 className="font-semibold">3. Enviar ao cliente</h2>
        <ProposalShare id={id} sentVersion={r.current_version ?? 0} canShare={!!r.quote_amount && !["approved", "converted"].includes(r.status)} dirty={dirty} />
      </section>}

      {/* 4. Negociação */}
      {(r.current_version ?? 0) > 0 && !["converted"].includes(r.status) && (
        <section className="space-y-3 rounded-2xl border border-mist-200 bg-white p-4 sm:p-5">
          <h2 className="font-semibold">4. Retorno de negociação</h2>
          <p className="text-sm text-graphite-600">{deal?.rep_id || r.rep_id ? "Entra na agenda do vendedor deste negócio." : "Entra na sua Minha agenda."}</p>
          <ProposalFollowUp id={id} />
        </section>
      )}

      {/* Versões e histórico */}
      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-mist-200 bg-white p-4 sm:p-5" data-testid="custom-versions">
          <h2 className="flex items-center gap-2 font-semibold"><FileText className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Versões enviadas</h2>
          {vs.length === 0 ? <p className="mt-2 text-sm text-graphite-500">Nenhuma versão enviada ainda.</p> : (
            <ul className="mt-2 divide-y divide-mist-200">
              {vs.map((v) => (
                <li key={v.version} className="py-2.5 text-sm" data-testid="custom-version">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">v{v.version} · {fmtMoney(Number(v.total), cur)}</span>
                    <a href={`/comercial/personalizados/${id}/pdf?v=${v.version}`} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-brand underline">PDF</a>
                  </div>
                  <p className="text-xs text-graphite-500">Enviada {fmtDateTime(v.created_at, "pt")}{v.sent_by ? ` por ${v.sent_by}` : ""} · {v.views_count ? `${v.views_count} visualizações` : "não aberta"}</p>
                  {v.decision && <p className="text-xs font-medium">{v.decision === "approved" ? "Aprovada" : v.decision === "rejected" ? "Recusada" : "Alteração pedida"} por {v.decided_name ?? "cliente"}{v.decided_doc ? ` (Doc. ${v.decided_doc})` : ""} {v.decided_at ? ` em ${fmtDateTime(v.decided_at, "pt")}` : ""}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="rounded-2xl border border-mist-200 bg-white p-4 sm:p-5" data-testid="custom-history">
          <h2 className="flex items-center gap-2 font-semibold"><History className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Histórico</h2>
          {ev.length === 0 ? <p className="mt-2 text-sm text-graphite-500">Sem registros ainda.</p> : (
            <ol className="mt-2 space-y-2.5 border-l border-mist-200 pl-4">
              {ev.map((e) => (
                <li key={e.id} className="relative text-sm" data-testid="custom-event">
                  <span className={clsx("absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full", ["approved", "converted"].includes(e.kind) ? "bg-emerald-600" : ["rejected", "expired"].includes(e.kind) ? "bg-red-600" : e.kind === "changes" ? "bg-amber-500" : e.kind === "viewed" ? "bg-sky-500" : "bg-brand")} />
                  <p><b>{EVENT_LABEL[e.kind] ?? e.kind}</b>{e.version ? ` · v${e.version}` : ""}</p>
                  <p className="text-xs text-graphite-500">{fmtDateTime(e.created_at, "pt")}{e.actor ? ` · ${e.actor}` : ""}</p>
                  {e.detail && <p className="text-xs text-graphite-600">{e.detail}</p>}
                </li>
              ))}
            </ol>
          )}
        </div>
      </section>

      <details className="rounded-2xl border border-mist-200 bg-white">
        <summary className="flex min-h-[48px] cursor-pointer list-none items-center px-4 text-sm font-semibold [&::-webkit-details-marker]:hidden">Dados do cliente e do pedido</summary>
        <div className="border-t border-mist-200 p-4">
          <ProposalDataForm id={id} v={{ business_name: r.business_name, contact_name: r.contact_name, contact_phone: r.contact_phone, description: r.description, client_id: r.client_id ?? null, deal_id: r.deal_id ?? null }} clients={clients ?? []} deals={deals ?? []} />
          <form action={deleteCustomRequest} className="mt-4 border-t border-mist-200 pt-3">
            <input type="hidden" name="id" value={id} />
            <button className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-red-200 px-3 text-sm font-medium text-red-700" data-testid="custom-delete"><Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Excluir (dá para desfazer)</button>
          </form>
        </div>
      </details>
    </AdminPage>
  );
}

function Analysis({ rep, rate, cur, at }: { rep: CustomReport; rate: number; cur: Currency; at: string | null }) {
  const comp = (rep.composition ?? []).filter((c) => c.hours_rec || c.hours_max);
  const v = (h: number) => fmtMoney(roundMoney(h * rate, cur), cur);
  // Valor curto para caber 3 colunas no celular (ex.: Gs. 2,4 mi)
  const vs = (h: number) => {
    const n = roundMoney(h * rate, cur);
    if (cur === "PYG" && n >= 1e6) return `${(n / 1e6).toLocaleString("es-PY", { maximumFractionDigits: 1 })} mi`;
    return fmtMoney(n, cur).replace(/^(Gs\.|US\$|R\$)\s/, "");
  };
  return (
    <details className="rounded-xl border border-brand/20 bg-brand/[0.03]" open data-testid="custom-report">
      <summary className="flex min-h-[48px] cursor-pointer list-none items-center gap-2 px-3.5 text-sm font-semibold text-brand [&::-webkit-details-marker]:hidden">
        <Sparkles className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Análise do projeto
        <span className="ml-auto text-xs font-normal text-graphite-500">Complexidade {CX[rep.complexity] ?? "—"}</span>
      </summary>
      <div className="space-y-4 border-t border-brand/10 p-3.5 text-[14px]">
        {rep.project_name && <p className="text-[17px] font-semibold">{rep.project_name}</p>}
        {rep.system_type && <p className="text-graphite-600">{rep.system_type}</p>}
        <S t="Resumo executivo"><p>{rep.summary}</p></S>
        {rep.goal && <S t="Para que serve"><p>{rep.goal}</p></S>}
        {rep.modules?.length > 0 && (
          <S t="Módulos e funcionalidades">
            <div className="space-y-2" data-testid="custom-report-modules">
              {rep.modules.map((m, k) => (
                <div key={k} className="rounded-lg border border-mist-200 bg-white p-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <b>{m.name}</b>
                    <span className="text-xs text-graphite-500">{m.complexity ? `Complexidade ${CX[m.complexity]}` : ""}{m.features?.length ? ` · ${m.features.reduce((t, f) => t + f.hours_rec, 0)} h` : ""}</span>
                  </div>
                  <p className="text-graphite-600">{m.description}</p>
                  {m.features && m.features.length > 0 && (
                    <table className="mt-1.5 w-full text-[13px]">
                      <thead><tr className="text-left text-[11px] uppercase tracking-[0.05em] text-graphite-500"><th className="py-1 font-semibold">Funcionalidade</th><th className="w-14 text-right font-semibold">Mín</th><th className="w-14 text-right font-semibold">Rec</th><th className="w-14 text-right font-semibold">Máx</th></tr></thead>
                      <tbody>{m.features.map((f, j) => <tr key={j} className="border-t border-mist-200"><td className="py-1 pr-2">{f.name}</td><td className="text-right tabular-nums">{f.hours_min}</td><td className="text-right font-semibold tabular-nums">{f.hours_rec}</td><td className="text-right tabular-nums">{f.hours_max}</td></tr>)}</tbody>
                    </table>
                  )}
                </div>
              ))}
            </div>
          </S>
        )}
        {comp.length > 0 && (
          <S t={`Composição dos custos (valor da hora ${fmtMoney(rate, cur)}${cur === "PYG" ? "; mi = milhões de Gs." : ""})`}>
            <div className="overflow-x-auto">
              <table className="w-full text-[13px]" data-testid="custom-composition">
                <thead><tr className="text-left text-[11px] uppercase tracking-[0.05em] text-graphite-500"><th className="py-1 font-semibold">Área</th><th className="text-right font-semibold">Mín.</th><th className="text-right font-semibold">Rec.</th><th className="text-right font-semibold">Máx.</th></tr></thead>
                <tbody>
                  {comp.map((c) => (
                    <tr key={c.area} className="border-t border-mist-200 align-top">
                      <td className="py-1.5 pr-2"><b>{AREA_LABEL[c.area] ?? c.area}</b>{c.note ? <span className="block text-xs text-graphite-500">{c.note}</span> : null}</td>
                      <td className="whitespace-nowrap pl-2 text-right tabular-nums">{c.hours_min} h<span className="block text-xs text-graphite-500">{vs(c.hours_min)}</span></td>
                      <td className="whitespace-nowrap pl-2 text-right font-semibold tabular-nums">{c.hours_rec} h<span className="block text-xs font-normal text-graphite-500">{vs(c.hours_rec)}</span></td>
                      <td className="whitespace-nowrap pl-2 text-right tabular-nums">{c.hours_max} h<span className="block text-xs text-graphite-500">{vs(c.hours_max)}</span></td>
                    </tr>
                  ))}
                  <tr className="border-t-2 border-graphite/20 font-semibold">
                    <td className="py-1.5">Total</td>
                    {(["min", "rec", "max"] as const).map((k) => <td key={k} className="whitespace-nowrap pl-2 text-right tabular-nums" data-testid={`custom-total-${k}`}>{scenarioHours(rep, k)} h<span className="block">{vs(scenarioHours(rep, k))}</span></td>)}
                  </tr>
                  {rep.days_rec ? <tr className="text-xs text-graphite-600"><td className="py-1">Prazo estimado</td><td className="text-right">{rep.days_min} dias</td><td className="text-right">{rep.days_rec} dias</td><td className="text-right">{rep.days_max} dias</td></tr> : null}
                </tbody>
              </table>
            </div>
          </S>
        )}
        {rep.maintenance?.hours_month ? <S t="Manutenção"><p>{rep.maintenance.recommended ? "Recomendada" : "Opcional"}: {rep.maintenance.hours_month} h/mês ({v(rep.maintenance.hours_month)}/mês). {rep.maintenance.note}</p></S> : null}
        {rep.technologies?.length ? <S t="Tecnologias sugeridas"><L items={rep.technologies} /></S> : null}
        {rep.integrations?.length > 0 && <S t="Integrações"><L items={rep.integrations} /></S>}
        {rep.justification && <S t="Justificativa das horas"><p>{rep.justification}</p></S>}
        {rep.assumptions?.length ? <S t="Premissas usadas"><L items={rep.assumptions} /></S> : null}
        {rep.risks?.length ? <S t="Riscos e pontos de atenção"><L items={rep.risks} /></S> : null}
        {rep.open_questions?.length > 0 && <S t="Confirmar com o cliente antes de fechar"><div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5" data-testid="custom-questions"><L items={rep.open_questions} /></div></S>}
        {rep.sources?.length ? <S t="De onde a IA tirou"><L items={rep.sources} /></S> : null}
        <p className="border-t border-brand/10 pt-2 text-xs text-graphite-500">Gerado por IA{at ? ` em ${fmtDateTime(at, "pt")}` : ""}. Os valores são estimativas calculadas com os parâmetros da Araújo, não preços de mercado: revise antes de enviar.</p>
      </div>
    </details>
  );
}
function S({ t, children }: { t: string; children: React.ReactNode }) {
  return <div><p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-graphite-500">{t}</p><div className="mt-1">{children}</div></div>;
}
function L({ items }: { items: string[] }) {
  return <ul className="list-disc space-y-0.5 pl-5">{items.map((x, k) => <li key={k}>{x}</li>)}</ul>;
}
