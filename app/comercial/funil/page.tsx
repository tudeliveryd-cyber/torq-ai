import clsx from "clsx";
import Link from "@/components/app/app-link";
import { AdminPage, Badge } from "@/components/admin/ui";
import { requireSales } from "@/lib/sales-auth";
import { STAGES, todayAsuncion, type SalesDeal, type SalesVisit, type Stage } from "@/lib/sales";
import { STAGE, fmtDateShort, fmtDateTime, fmtGs, stageTone } from "@/lib/sales-labels";

export const metadata = { title: "Funil de vendas" };
export const dynamic = "force-dynamic";

const PERIODS = [["mes", "Este mês"], ["30", "30 dias"], ["90", "90 dias"], ["ano", "Este ano"], ["tudo", "Tudo"]] as const;

function since(p: string): string | null {
  const today = todayAsuncion();
  if (p === "tudo") return null;
  if (p === "mes") return `${today.slice(0, 7)}-01T00:00:00-03:00`;
  if (p === "ano") return `${today.slice(0, 4)}-01-01T00:00:00-03:00`;
  const days = p === "90" ? 90 : 30;
  return new Date(Date.now() - days * 864e5).toISOString();
}

export default async function Funnel({ searchParams }: { searchParams: Promise<{ rep?: string; p?: string }> }) {
  const { supabase } = await requireSales();
  const sp = await searchParams;
  const rep = sp.rep ?? "";
  const period = PERIODS.some(([k]) => k === sp.p) ? sp.p! : "mes";
  const from = since(period);
  let dq = supabase.from("sales_deals").select("*").order("updated_at", { ascending: false }).limit(3000);
  if (rep) dq = dq.eq("rep_id", rep);
  let vq = supabase.from("sales_visits").select("id, deal_id, rep_id, status, scheduled_at, reported_at, parent_id, kind").limit(10000);
  if (rep) vq = vq.eq("rep_id", rep);
  const [{ data: dd }, { data: vv }, { data: reps }] = await Promise.all([dq, vq, supabase.from("sales_reps").select("id, name, active").order("name")]);
  const deals = (dd ?? []) as SalesDeal[];
  const visits = (vv ?? []) as Pick<SalesVisit, "id" | "deal_id" | "rep_id" | "status" | "scheduled_at" | "reported_at" | "parent_id" | "kind">[];
  const repList = (reps ?? []) as { id: string; name: string; active: boolean }[];
  const repName = new Map(repList.map((r) => [r.id, r.name]));
  const inP = (iso: string | null) => !!iso && (!from || iso >= from);

  const won = deals.filter((d) => d.stage === "won" && inP(d.won_at));
  const lost = deals.filter((d) => d.stage === "lost" && inP(d.lost_at));
  const visitedIds = new Set(visits.filter((v) => v.status === "done" && inP(v.reported_at)).map((v) => v.deal_id));
  const pendingReturns = visits.filter((v) => v.status === "scheduled" && v.parent_id && v.kind !== "install").length;
  const installAt = new Map<string, string>();
  for (const v of visits.filter((x) => x.kind === "install" && x.status === "scheduled").sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))) if (v.deal_id && !installAt.has(v.deal_id)) installAt.set(v.deal_id, v.scheduled_at);
  const nextOf = new Map<string, string>();
  for (const v of visits.filter((x) => x.status === "scheduled").sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))) if (v.deal_id && !nextOf.has(v.deal_id)) nextOf.set(v.deal_id, v.scheduled_at);
  const total = won.reduce((s, d) => s + Number(d.won_amount ?? 0), 0);
  const count = (s: Stage) => deals.filter((d) => d.stage === s).length;

  const kpis: [string, number | string, string?, string?][] = [
    ["Novos contatos", deals.filter((d) => inP(d.created_at)).length, "criados no período"],
    ["Empresas visitadas", visitedIds.size, "no período"],
    ["Em negociação", count("negotiating"), "agora"],
    ["Em análise", count("analysis"), "agora"],
    ["Retornos pendentes", pendingReturns, "agora"],
    ["Instalações pendentes", installAt.size, "vendas para instalar"],
    ["Vendas concretadas", won.length, "no período", "ok"],
    ["Perdidos", lost.length, "no período"],
    ["Valor vendido", fmtGs(total), "no período", "ok"],
    ["Conversão geral", won.length + lost.length ? `${Math.round((won.length / (won.length + lost.length)) * 100)}%` : "—", "vendas ÷ (vendas + perdidos)"],
    ["Propostas em aberto", deals.filter((d) => d.proposal_at && d.stage !== "won" && d.stage !== "lost").length, "enviadas, ainda sem venda"],
  ];

  // Conversão por vendedor: vendas ÷ (vendas + perdidos) no período
  const byRep = repList
    .map((r) => {
      const w = won.filter((d) => (d.won_rep_id ?? d.rep_id) === r.id);
      const l = lost.filter((d) => d.rep_id === r.id).length;
      const vis = new Set(visits.filter((v) => v.rep_id === r.id && v.status === "done" && inP(v.reported_at)).map((v) => v.deal_id)).size;
      const open = deals.filter((d) => d.rep_id === r.id && d.stage !== "won" && d.stage !== "lost").length;
      return { r, won: w.length, lost: l, vis, open, value: w.reduce((s, d) => s + Number(d.won_amount ?? 0), 0), rate: w.length + l ? Math.round((w.length / (w.length + l)) * 100) : null };
    })
    .filter((x) => !rep || x.r.id === rep)
    .filter((x) => x.r.active || x.won || x.lost || x.open);

  // Quadro: etapas abertas mostram tudo; vendas e perdidos só do período
  const column = (s: Stage) => deals.filter((d) => d.stage === s && (s === "won" ? inP(d.won_at) : s === "lost" ? inP(d.lost_at) : true));

  return (
    <AdminPage title="Funil de vendas" subtitle="Cada empresa em uma etapa. Venda concretada só com a contratação confirmada.">
      <form className="flex flex-wrap gap-2" data-testid="funnel-filters">
        <select name="rep" defaultValue={rep} className="h-11 min-w-0 flex-1 rounded-lg border border-mist-200 bg-white px-3 text-sm sm:flex-none">
          <option value="">Todos os vendedores</option>
          {repList.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
        <select name="p" defaultValue={period} className="h-11 rounded-lg border border-mist-200 bg-white px-3 text-sm">
          {PERIODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <button className="h-11 rounded-lg bg-graphite px-4 text-sm font-semibold text-white">Filtrar</button>
      </form>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="funnel-kpis">
        {kpis.map(([label, value, hint, tone]) => (
          <div key={label} className={clsx("rounded-xl border bg-white p-3.5", tone === "ok" ? "border-emerald-600/40" : "border-mist-200")}>
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-graphite-500">{label}</p>
            <p className={clsx("mt-1 text-[clamp(18px,5vw,24px)] font-semibold tabular-nums", tone === "ok" && "text-emerald-800")} data-testid={`kpi-${label}`}>{value}</p>
            {hint && <p className="text-[11px] text-graphite-500">{hint}</p>}
          </div>
        ))}
      </div>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Conversão por vendedor</h2>
        <div className="overflow-x-auto rounded-xl border border-mist-200 bg-white">
          <table className="w-full min-w-[520px] text-sm" data-testid="rep-conversion">
            <thead className="text-left text-[11px] uppercase tracking-wide text-graphite-500">
              <tr><th className="px-3 py-2">Vendedor</th><th className="px-3 py-2 text-right">Visitadas</th><th className="px-3 py-2 text-right">Em aberto</th><th className="px-3 py-2 text-right">Vendas</th><th className="px-3 py-2 text-right">Perdidos</th><th className="px-3 py-2 text-right">Conversão</th><th className="px-3 py-2 text-right">Valor</th></tr>
            </thead>
            <tbody>
              {byRep.map((x) => (
                <tr key={x.r.id} className="border-t border-mist-200">
                  <td className="px-3 py-2 font-medium">{x.r.name}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{x.vis}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{x.open}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{x.won}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{x.lost}</td>
                  <td className="px-3 py-2 text-right font-semibold tabular-nums">{x.rate === null ? "—" : `${x.rate}%`}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{fmtGs(x.value)}</td>
                </tr>
              ))}
              {!byRep.length && <tr><td colSpan={7} className="px-3 py-6 text-center text-graphite-500">Sem vendedores.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-graphite-500">Conversão = vendas concretadas ÷ (vendas + perdidos) no período.</p>
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Quadro por etapa</h2>
        <div className="-mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
          <div className="flex gap-3" data-testid="kanban">
            {STAGES.map((s) => {
              const list = column(s);
              return (
                <div key={s} className={clsx("w-[78vw] max-w-[290px] shrink-0 rounded-xl p-2 sm:w-[260px]", s === "won" ? "bg-emerald-50" : s === "lost" ? "bg-red-50/70" : "bg-mist-200/60")} data-testid={`col-${s}`}>
                  <div className="flex items-center justify-between px-1.5 pb-2 pt-1">
                    <h3 className="text-[13px] font-semibold">{STAGE.pt[s]}</h3>
                    <span className="text-xs tabular-nums text-graphite-500">{list.length}</span>
                  </div>
                  <div className="space-y-2">
                    {list.slice(0, 60).map((d) => (
                      <Link key={d.id} href={`/comercial/negocio/${d.id}`} className="block rounded-lg border border-mist-200 bg-white p-3 hover:border-graphite-500" data-testid="deal-card">
                        <p className="truncate text-[14px] font-semibold">{d.business_name}</p>
                        <p className="truncate text-[12px] text-graphite-500">{[repName.get(d.rep_id ?? ""), d.city].filter(Boolean).join(" · ") || "Sem vendedor"}</p>
                        {s === "won" ? (
                          <>
                            <p className="mt-1.5 text-[12px] font-semibold text-emerald-800">Venda confirmada{d.won_amount ? ` · ${fmtGs(Number(d.won_amount))}` : ""}{d.won_at ? ` · ${fmtDateShort(d.won_at, "pt").slice(0, 5)}` : ""}</p>
                            <p className="mt-0.5 text-[12px] text-graphite-600" data-testid="install-status">
                              {d.installed_at ? `Instalado em ${fmtDateShort(d.installed_at, "pt").slice(0, 5)}` : installAt.get(d.id) ? `Instalação: ${fmtDateTime(installAt.get(d.id)!, "pt")}` : "Instalação não agendada"}
                            </p>
                          </>
                        ) : s === "lost" ? (
                          <p className="mt-1.5 line-clamp-2 text-[12px] text-red-800">{d.lost_reason}</p>
                        ) : (
                          <>
                            {nextOf.get(d.id) && <p className="mt-1.5 text-[12px] text-graphite-600">Próximo: {fmtDateTime(nextOf.get(d.id)!, "pt")}</p>}
                            {(d.demo_at || d.proposal_at) && (
                              <div className="mt-1.5 flex flex-wrap gap-1">
                                {d.demo_at && <Badge>Demonstração</Badge>}
                                {d.proposal_at && <Badge>Proposta enviada</Badge>}
                              </div>
                            )}
                          </>
                        )}
                      </Link>
                    ))}
                    {!list.length && <p className="px-1.5 pb-2 text-[12px] text-graphite-500">Nenhum.</p>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
      <p className="text-xs text-graphite-500">
        Para colocar uma empresa nova no funil, crie uma <Link href="/comercial/visita/nova" className="underline">nova visita</Link>.
        {" "}<Badge tone={stageTone("won")}>Venda concretada</Badge> é diferente de demonstração ou proposta enviada.
      </p>
    </AdminPage>
  );
}
