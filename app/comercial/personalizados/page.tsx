import clsx from "clsx";
import { ChevronRight, Eye, Plus, RotateCcw, Settings2, Trash2 } from "lucide-react";
import Link from "@/components/app/app-link";
import { AdminPage, Badge, Stat } from "@/components/admin/ui";
import { CustomRequestForm } from "@/components/sales/custom-request-form";
import { ProposalDefaults } from "@/components/admin/sales-custom";
import { requireSales } from "@/lib/sales-auth";
import { CUSTOM_STATUS, customTone, fmtDateTime } from "@/lib/sales-labels";
import { deleteCustomRequest } from "@/app/actions/sales-custom";
import { fmtMoney, proposalCode, type Currency } from "@/lib/proposal";
import { expireDue } from "@/lib/proposal-expire";

export const metadata = { title: "Propostas" };
export const dynamic = "force-dynamic";

interface Row {
  id: string; business_name: string; contact_name: string | null; status: string; quote_amount: number | null; author_name: string | null;
  deleted_at: string | null; created_at: string; updated_at: string; proposal_no?: number | null; project_name?: string | null; currency?: Currency;
  current_version?: number; sent_at?: string | null; views_count?: number; last_viewed_at?: string | null; client_decided_at?: string | null;
  final_amount?: number | null; original_amount?: number | null; share_expires_at?: string | null;
}

const OPEN = ["draft", "review", "sent", "viewed", "negotiating", "changes"];

export default async function Proposals({ searchParams }: { searchParams: Promise<{ st?: string; q?: string }> }) {
  const { supabase, isAdmin } = await requireSales("/comercial/personalizados");
  const sp = await searchParams;
  const st = Object.keys(CUSTOM_STATUS).includes(sp.st ?? "") ? sp.st! : sp.st === "open" ? "open" : "";
  const q = (sp.q ?? "").trim().toLowerCase().slice(0, 80);
  await expireDue(supabase);
  const { data, error } = await supabase.from("sales_custom_requests").select("*").order("created_at", { ascending: false }).limit(500);
  const all = (data ?? []) as Row[];
  const alive = all.filter((r) => !r.deleted_at);
  const deleted = all.filter((r) => r.deleted_at);
  const list = alive
    .filter((r) => (st === "open" ? OPEN.includes(r.status) : st ? r.status === st : true))
    .filter((r) => !q || `${r.business_name} ${r.project_name ?? ""} ${r.contact_name ?? ""} ${proposalCode(r.proposal_no, r.created_at)}`.toLowerCase().includes(q));
  const v38 = all.length === 0 || "current_version" in (all[0] ?? {});
  const [{ data: cfg }, { data: clients }, { data: deals }] = await Promise.all([
    supabase.from("sales_config").select("proposal_cost_hour, proposal_margin_pct, proposal_currency, proposal_valid_days, proposal_payment_terms").eq("id", 1).maybeSingle(),
    supabase.from("sales_clients").select("id, business_name, contact_name, contact_phone").order("business_name").limit(500),
    supabase.from("sales_deals").select("id, business_name, contact_name, contact_phone, stage").not("stage", "in", "(won,lost)").order("updated_at", { ascending: false }).limit(300),
  ]);

  // Indicadores
  const sent = alive.filter((r) => (r.current_version ?? 0) > 0);
  const decided = alive.filter((r) => ["approved", "converted", "rejected"].includes(r.status));
  const won = alive.filter((r) => ["approved", "converted"].includes(r.status));
  const rate = decided.length ? Math.round((won.length / decided.length) * 100) : null;
  const sum = (l: Row[], k: "quote_amount" | "final_amount") => l.reduce((t, r) => t + Number(r[k] ?? r.quote_amount ?? 0), 0);
  const negotiating = alive.filter((r) => ["sent", "viewed", "negotiating", "changes"].includes(r.status));
  const viewed = sent.filter((r) => (r.views_count ?? 0) > 0).length;
  const cur: Currency = (cfg?.proposal_currency as Currency) ?? "PYG";
  const funnel = [
    ["Criadas", alive.length], ["Enviadas", sent.length], ["Visualizadas", viewed], ["Aprovadas", won.length], ["Convertidas", alive.filter((r) => r.status === "converted").length],
  ] as const;

  return (
    <AdminPage title="Propostas" subtitle="Do pedido do cliente à proposta aprovada: documentos, análise com IA, valores, link e acompanhamento.">
      {error && <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" data-testid="custom-migration">Falta rodar a migração 35 no Supabase.</p>}
      {!error && !v38 && <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" data-testid="custom-migration">Falta rodar a migração 38 no Supabase para liberar as Propostas Inteligentes.</p>}
      {!error && (
        <details className="rounded-xl border border-mist-200 bg-white" data-testid="custom-new">
          <summary className="flex min-h-[52px] cursor-pointer list-none items-center gap-2 px-4 font-semibold text-brand [&::-webkit-details-marker]:hidden">
            <Plus className="h-5 w-5" strokeWidth={2} aria-hidden="true" /> Nova proposta
          </summary>
          <div className="border-t border-mist-200 p-4 sm:p-6"><CustomRequestForm openAfter clients={clients ?? []} deals={deals ?? []} /></div>
        </details>
      )}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="custom-kpis">
        <Stat label="Em aberto" value={alive.filter((r) => OPEN.includes(r.status)).length} hint={negotiating.length ? `${fmtMoney(sum(negotiating, "quote_amount"), cur)} em negociação` : undefined} />
        <Stat label="Taxa de aprovação" value={rate === null ? "—" : `${rate}%`} hint={decided.length ? `${won.length} de ${decided.length} respondidas` : "ainda sem respostas"} tone={rate !== null && rate >= 50 ? "brand" : undefined} />
        <Stat label="Valor aprovado" value={fmtMoney(sum(won, "final_amount"), cur)} hint={`${won.length} proposta${won.length === 1 ? "" : "s"}`} />
        <Stat label="Aguardando cliente" value={alive.filter((r) => ["sent", "viewed"].includes(r.status)).length} tone={alive.some((r) => r.status === "changes") ? "warn" : undefined} hint={alive.some((r) => r.status === "changes") ? `${alive.filter((r) => r.status === "changes").length} com alteração pedida` : undefined} />
      </section>
      <section className="rounded-xl border border-mist-200 bg-white p-4" data-testid="custom-funnel">
        <p className="text-sm font-semibold">Funil</p>
        <div className="mt-3 space-y-1.5">
          {funnel.map(([l, n]) => (
            <div key={l} className="flex items-center gap-3 text-sm">
              <span className="w-24 shrink-0 text-graphite-600">{l}</span>
              <div className="h-6 flex-1 overflow-hidden rounded-md bg-mist"><div className="h-full rounded-md bg-brand/80" style={{ width: `${alive.length ? Math.max(4, (n / alive.length) * 100) : 0}%` }} /></div>
              <span className="w-8 text-right font-semibold tabular-nums">{n}</span>
            </div>
          ))}
        </div>
      </section>
      <form className="flex flex-wrap items-center gap-1.5" data-testid="custom-filter">
        {[["", "Todas"], ["open", "Em aberto"], ...Object.entries(CUSTOM_STATUS)].map(([k, l]) => (
          <Link key={k} href={`/comercial/personalizados${k ? `?st=${k}` : ""}`} className={clsx("flex min-h-[38px] items-center rounded-lg px-3 text-sm font-semibold", st === k ? "bg-graphite text-white" : "bg-white text-graphite-600")}>{l}</Link>
        ))}
        {st && <input type="hidden" name="st" value={st} />}
        <input name="q" defaultValue={sp.q ?? ""} placeholder="Buscar cliente, projeto ou nº" className="ml-auto h-[38px] min-w-[200px] flex-1 rounded-lg border border-mist-200 bg-white px-3 text-sm sm:flex-none" data-testid="custom-search" />
      </form>
      {list.length === 0 ? (
        <p className="rounded-xl border border-dashed border-mist-200 bg-white px-6 py-12 text-center text-graphite-600">Nenhuma proposta{st || q ? " com esse filtro" : " ainda"}.</p>
      ) : (
        <div className="space-y-2.5" data-testid="custom-list">
          {list.map((r) => (
            <Link key={r.id} href={`/comercial/personalizados/${r.id}`} className="flex items-center gap-3 rounded-xl border border-mist-200 bg-white p-4 hover:border-brand/40" data-testid="custom-card">
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-semibold tabular-nums text-graphite-500">{proposalCode(r.proposal_no, r.created_at)}{r.current_version ? ` · v${r.current_version}` : ""}</p>
                <h2 className="truncate font-semibold">{r.project_name || r.business_name}</h2>
                <p className="truncate text-sm text-graphite-600">{r.project_name ? r.business_name : r.contact_name ?? ""}</p>
                <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-graphite-500">
                  <span>{fmtDateTime(r.created_at, "pt").slice(0, 10)} · {r.author_name ?? "Equipe"}</span>
                  {(r.views_count ?? 0) > 0 && <span className="inline-flex items-center gap-1" data-testid="custom-views"><Eye className="h-3.5 w-3.5" aria-hidden="true" /> {r.views_count} · {r.last_viewed_at ? fmtDateTime(r.last_viewed_at, "pt") : ""}</span>}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <Badge tone={customTone(r.status)}>{CUSTOM_STATUS[r.status] ?? r.status}</Badge>
                {r.quote_amount ? <span className="text-sm font-semibold tabular-nums">{fmtMoney(Number(r.final_amount ?? r.quote_amount), r.currency ?? "PYG")}</span> : null}
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-graphite-500" strokeWidth={1.75} aria-hidden="true" />
            </Link>
          ))}
        </div>
      )}
      {cfg && (
        <details className="rounded-xl border border-mist-200 bg-white" data-testid="custom-settings">
          <summary className="flex min-h-[48px] cursor-pointer list-none items-center gap-2 px-4 text-sm font-semibold [&::-webkit-details-marker]:hidden">
            <Settings2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Parâmetros de preço da empresa
          </summary>
          <div className="border-t border-mist-200 p-4">
            <ProposalDefaults cost={Number(cfg.proposal_cost_hour)} margin={Number(cfg.proposal_margin_pct)} currency={cfg.proposal_currency as Currency} validDays={cfg.proposal_valid_days} payment={cfg.proposal_payment_terms} canEdit={isAdmin} />
          </div>
        </details>
      )}
      {deleted.length > 0 && (
        <details className="rounded-xl border border-mist-200 bg-white">
          <summary className="flex min-h-[48px] cursor-pointer list-none items-center gap-2 px-4 text-sm font-medium text-graphite-600 [&::-webkit-details-marker]:hidden">
            <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Excluídas ({deleted.length})
          </summary>
          <div className="space-y-2 border-t border-mist-200 p-3">
            {deleted.map((r) => (
              <form key={r.id} action={deleteCustomRequest} className="flex items-center justify-between gap-3 rounded-lg bg-mist/50 px-3 py-2">
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="restore" value="1" />
                <span className="min-w-0 truncate text-sm">{r.project_name || r.business_name}</span>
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
