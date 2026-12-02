import clsx from "clsx";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "@/components/app/app-link";
import { AdminPage, Badge } from "@/components/admin/ui";
import { AdminForm } from "@/components/admin/forms";
import { QuickAction } from "@/components/admin/sales-forms";
import { Field, Input, Select } from "@/components/ui/field";
import { requireSales } from "@/lib/sales-auth";
import { todayAsuncion, type SalesClient, type SalesProduct } from "@/lib/sales";
import { commissions, monthSummary, type CommissionCfg, type PayRow, type RepRule } from "@/lib/sales-summary";
import { CONNECTOR_LABEL, isConnector } from "@/lib/connectors/types";
import { fmtDateShort, fmtGs } from "@/lib/sales-labels";
import { saveCommission, setCommissionPaid } from "@/app/actions/sales-money";

export const metadata = { title: "Resumo do mês" };
export const dynamic = "force-dynamic";

const monthName = (m: string) => new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${m}-01T12:00:00Z`)).replace(/^./, (c) => c.toUpperCase());
const shift = (m: string, n: number) => { const d = new Date(`${m}-01T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); };
const MODE_LABEL: Record<CommissionCfg["mode"], string> = { recurring: "% de cada mensalidade paga", first: "% só do 1º mês pago", fixed: "Valor fixo por cliente novo" };

export default async function Resumo({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { supabase, isAdmin } = await requireSales();
  const sp = await searchParams;
  const today = todayAsuncion();
  const cur = today.slice(0, 7);
  const month = /^\d{4}-\d{2}$/.test(sp.m ?? "") && sp.m! <= cur ? sp.m! : cur;
  const [{ data: cs }, { data: pays }, { data: prods }, { data: reps }, { data: cfgRow }, { data: rules }, { data: payouts }] = await Promise.all([
    supabase.from("sales_clients").select("*").limit(5000),
    supabase.from("sales_client_payments").select("client_id, period, amount, paid_at").limit(50000),
    supabase.from("sales_products").select("*"),
    supabase.from("sales_reps").select("id, name, active").order("name"),
    supabase.from("sales_config").select("*").eq("id", 1).maybeSingle(),
    // Migração 31: sem ela, vêm vazios e a comissão usa 10% de cada mensalidade
    supabase.from("sales_commission_rules").select("*"),
    supabase.from("sales_commission_payouts").select("*").eq("period", `${month}-01`),
  ]);
  const clients = (cs ?? []) as SalesClient[];
  const products = (prods ?? []) as (SalesProduct & { connector?: string | null })[];
  const prodById = new Map(products.map((p) => [p.id, p]));
  const sysOf = (c: SalesClient) => (isConnector(c.source) && c.source !== "outro" ? CONNECTOR_LABEL[c.source] : prodById.get(c.product_id ?? "")?.name) ?? "Sem sistema";
  const payRows = (pays ?? []) as PayRow[];
  const s = monthSummary(clients, payRows, today, month, sysOf);
  const cfgAny = cfgRow as { commission_mode?: CommissionCfg["mode"]; commission_pct?: number; commission_fixed?: number } | null;
  const migrated = !!cfgAny && cfgAny.commission_mode !== undefined;
  const cfg: CommissionCfg = { mode: cfgAny?.commission_mode ?? "recurring", pct: Number(cfgAny?.commission_pct ?? 10), fixed: Number(cfgAny?.commission_fixed ?? 0) };
  const ruleRows = (rules ?? []) as RepRule[];
  const com = commissions(clients, payRows, month, cfg, ruleRows);
  const repList = (reps ?? []) as { id: string; name: string; active: boolean }[];
  const repName = new Map(repList.map((r) => [r.id, r.name]));
  const paidOut = new Map(((payouts ?? []) as { rep_id: string; amount: number; paid_at: string }[]).map((p) => [p.rep_id, p]));
  const totalCom = com.reduce((t, c) => t + c.amount, 0);
  const isCur = month === cur;
  const kpis: [string, string, string?, boolean?][] = [
    ["Receita mensal", fmtGs(s.total.mrr), `${s.total.active} cliente(s) ativo(s)`],
    [isCur ? "Recebido este mês" : "Recebido no mês", fmtGs(s.total.received)],
    ["Em atraso", fmtGs(s.total.overdue), `${s.total.overdueCount} cliente(s)`, s.total.overdue > 0],
    ["Clientes novos", String(s.total.newCount), s.total.blocked ? `${s.total.blocked} bloqueado(s)` : undefined],
  ];

  return (
    <AdminPage title="Resumo do mês" subtitle="Quanto entra por mês, quanto já foi recebido, quem está atrasado e a comissão de cada vendedor.">
      <div className="flex items-center justify-between gap-2">
        <Link href={`/comercial/resumo?m=${shift(month, -1)}`} className="flex h-10 w-10 items-center justify-center rounded-lg border border-mist-200 bg-white" aria-label="Mês anterior"><ChevronLeft className="h-4 w-4" /></Link>
        <div className="text-center">
          <p className="font-semibold" data-testid="resumo-month">{monthName(month)}</p>
          {!isCur && <Link href="/comercial/resumo" className="text-xs font-medium text-brand">Voltar para este mês</Link>}
        </div>
        {isCur ? <span className="h-10 w-10" /> : <Link href={`/comercial/resumo?m=${shift(month, 1)}`} className="flex h-10 w-10 items-center justify-center rounded-lg border border-mist-200 bg-white" aria-label="Próximo mês"><ChevronRight className="h-4 w-4" /></Link>}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {kpis.map(([l, v, hint, alert]) => (
          <div key={l} className={clsx("rounded-xl border bg-white p-3.5", alert ? "border-red-300" : "border-mist-200")} data-testid={`resumo-kpi-${l}`}>
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-graphite-500">{l}</p>
            <p className={clsx("mt-1 text-[clamp(17px,4.6vw,22px)] font-semibold tabular-nums", alert && "text-red-700")}>{v}</p>
            {hint && <p className="mt-0.5 text-xs text-graphite-500">{hint}</p>}
          </div>
        ))}
      </div>
      {!isCur && <p className="text-xs text-graphite-500">Receita mensal, em atraso e ativos são de hoje. Recebido, clientes novos e comissão são do mês escolhido.</p>}

      <section className="rounded-xl border border-mist-200 bg-white p-4" data-testid="resumo-systems">
        <h2 className="font-semibold">Por sistema</h2>
        {s.rows.length === 0 ? <p className="mt-2 text-sm text-graphite-600">Nenhum cliente ainda.</p> : (
          <div className="mt-3 -mx-1 overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead><tr className="text-left text-xs text-graphite-500"><th className="px-1 py-1.5 font-medium">Sistema</th><th className="px-1 font-medium">Ativos</th><th className="px-1 font-medium">Receita mensal</th><th className="px-1 font-medium">Recebido</th><th className="px-1 font-medium">Em atraso</th><th className="px-1 font-medium">Novos</th></tr></thead>
              <tbody className="divide-y divide-mist-200 tabular-nums">
                {[...s.rows, s.total].map((r) => (
                  <tr key={r.sys} className={r.sys === "Total" ? "font-semibold" : ""} data-testid="resumo-sys-row">
                    <td className="px-1 py-2">{r.sys === "Total" ? "Total" : <Link href={`/comercial/clientes${products.find((p) => p.name === r.sys) ? `?sys=${products.find((p) => p.name === r.sys)!.id}` : ""}`} className="underline decoration-mist-200">{r.sys}</Link>}</td>
                    <td className="px-1">{r.active}{r.blocked ? <span className="text-red-700"> ({r.blocked} bloq.)</span> : null}</td>
                    <td className="px-1">{fmtGs(r.mrr)}</td>
                    <td className="px-1">{fmtGs(r.received)}</td>
                    <td className={clsx("px-1", r.overdue > 0 && "text-red-700")}>{fmtGs(r.overdue)}</td>
                    <td className="px-1">{r.newCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-3 rounded-xl border border-mist-200 bg-white p-4" data-testid="resumo-commission">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-semibold">Comissão dos vendedores</h2>
          <Badge>{MODE_LABEL[cfg.mode]}{cfg.mode === "fixed" ? `: ${fmtGs(cfg.fixed)}` : `: ${cfg.pct}%`}</Badge>
        </div>
        <p className="text-sm text-graphite-600">Calculada sozinha pelos pagamentos recebidos no mês dos clientes de cada vendedor (o vendedor do cliente fica em Clientes › Editar).</p>
        {com.length === 0 ? <p className="text-sm text-graphite-600" data-testid="resumo-com-empty">Nenhuma comissão neste mês.</p> : (
          <ul className="divide-y divide-mist-200">
            {com.sort((a, b) => b.amount - a.amount).map((c) => {
              const po = paidOut.get(c.rep_id);
              return (
                <li key={c.rep_id} className="space-y-1.5 py-3" data-testid="resumo-com-row">
                  <div className="flex items-baseline justify-between gap-3">
                    <b className="min-w-0 truncate">{repName.get(c.rep_id) ?? "Vendedor removido"}</b>
                    <b className="shrink-0 tabular-nums" data-testid="resumo-com-amount">{fmtGs(c.amount)}</b>
                  </div>
                  <p className="text-xs text-graphite-600">{c.payments} pagamento(s) · {c.newClients} cliente(s) novo(s) · vendeu {fmtGs(c.base)}{cfg.mode === "fixed" ? ` · ${fmtGs(c.fixed)} por novo` : ` · vendedor ${c.pct}%`} · <span data-testid="resumo-com-company">fica para a empresa {fmtGs(Math.max(0, c.base - c.amount))}</span></p>
                  <div className="flex flex-wrap items-center gap-2">
                    {po ? <Badge tone="ok">Paga em {fmtDateShort(po.paid_at, "pt")}</Badge> : <Badge tone="warn">A pagar</Badge>}
                    {isAdmin && migrated && (po
                      ? <QuickAction tone="ghost" label="Desfazer" action={setCommissionPaid.bind(null, c.rep_id, `${month}-01`, c.amount, false)} testId="resumo-com-unpay" />
                      : c.amount > 0 && <QuickAction label="Marcar paga" action={setCommissionPaid.bind(null, c.rep_id, `${month}-01`, c.amount, true)} testId="resumo-com-pay" />)}
                  </div>
                </li>
              );
            })}
            <li className="space-y-1 py-2.5" data-testid="resumo-com-total">
              <div className="flex items-center justify-between font-semibold"><span>Total para os vendedores</span><span className="tabular-nums">{fmtGs(totalCom)}</span></div>
              <div className="flex items-center justify-between text-sm text-graphite-600"><span>Fica para a empresa (das vendas deles)</span><span className="tabular-nums" data-testid="resumo-com-company-total">{fmtGs(Math.max(0, com.reduce((s, c) => s + c.base, 0) - totalCom))}</span></div>
            </li>
          </ul>
        )}
        {isAdmin && (
          <details className="rounded-lg border border-mist-200 p-3">
            <summary className="cursor-pointer text-sm font-semibold" data-testid="resumo-com-rule">Regra da comissão</summary>
            {!migrated ? <p className="mt-2 text-sm text-amber-800">Para mudar a regra, rode a migração 31 no Supabase.</p> : (
              <div className="mt-3">
                <AdminForm action={saveCommission} submitLabel="Salvar regra">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label="Como calcular">
                      <Select name="mode" defaultValue={cfg.mode} data-testid="resumo-com-mode">
                        <option value="recurring">% de cada mensalidade paga</option>
                        <option value="first">% só do 1º mês pago</option>
                        <option value="fixed">Valor fixo por cliente novo</option>
                      </Select>
                    </Field>
                    <Field label="Porcentagem (%)"><Input name="pct" inputMode="decimal" defaultValue={String(cfg.pct)} data-testid="resumo-com-pct" /></Field>
                    <Field label="Valor fixo (Gs.)"><Input name="fixed" inputMode="numeric" defaultValue={String(cfg.fixed)} /></Field>
                  </div>
                  {repList.length > 0 && (
                    <div className="mt-3 space-y-2">
                      <p className="text-xs text-graphite-500">Porcentagem própria de cada vendedor (vazio = usa a geral). Ex.: 80 = o vendedor fica com 80% do que vende e 20% fica para a empresa.</p>
                      {repList.map((r) => {
                        const rr = ruleRows.find((x) => x.rep_id === r.id);
                        return (
                          <div key={r.id} className="grid grid-cols-[1fr_90px_120px] items-end gap-2">
                            <span className="pb-2.5 text-sm">{r.name}{r.active ? "" : " (inativo)"}</span>
                            <Field label="%"><Input name={`rep_${r.id}_pct`} inputMode="decimal" defaultValue={rr?.pct != null ? String(rr.pct) : ""} /></Field>
                            <Field label="Fixo (Gs.)"><Input name={`rep_${r.id}_fixed`} inputMode="numeric" defaultValue={rr?.fixed != null ? String(rr.fixed) : ""} /></Field>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </AdminForm>
              </div>
            )}
          </details>
        )}
      </section>
    </AdminPage>
  );
}
