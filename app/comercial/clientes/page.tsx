import clsx from "clsx";
import { AdminPage, Badge } from "@/components/admin/ui";
import { AdminForm } from "@/components/admin/forms";
import { QuickAction } from "@/components/admin/sales-forms";
import { CreateAccessForm } from "@/components/admin/sales-access-form";
import { PayLinkBox } from "@/components/admin/sales-paylink";
import { pagoparKeys } from "@/lib/pagopar";
import { Field, Input, Select } from "@/components/ui/field";
import Link from "@/components/app/app-link";
import { requireSales } from "@/lib/sales-auth";
import { blockClient, blockClientNow, confirmClient, endClientTrial, linkPulpitoClient, retryClientSystem, markClientPaid, saveClient, setAutoBlock, syncClientsNow, unblockClient, unmarkClientPaid } from "@/app/actions/sales";
import { centralState, syncAll } from "@/lib/connectors";
import { CONNECTOR_LABEL, isConnector } from "@/lib/connectors/types";
import { centralPlans, guiaCategoriesFull, VITRIX_RAMOS } from "@/lib/connectors/central-create";
import { amountFor, billingStatus, chargeStage, DEFAULT_GRACE, monthlyLedger, todayAsuncion, type ChargeStage, type SalesClient, type SalesClientLog, type SalesProduct } from "@/lib/sales";
import { fmtDateShort, fmtDateTime, fmtGs } from "@/lib/sales-labels";
import { commissionByPayment } from "@/lib/sales-summary";

export const metadata = { title: "Clientes e vencimentos" };
export const dynamic = "force-dynamic";

const monthLabel = (period: string) => new Intl.DateTimeFormat("pt-BR", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${period}T12:00:00Z`)).replace(".", "");

function ClientFields({ c, products, reps, today, isAdmin }: { c?: SalesClient; products: SalesProduct[]; reps: { id: string; name: string }[]; today: string; isAdmin?: boolean }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {c && <input type="hidden" name="id" value={c.id} />}
      <Field label="Cliente / empresa"><Input name="business_name" defaultValue={c?.business_name} required minLength={2} maxLength={160} /></Field>
      <Field label="Sistema">
        <Select name="product_id" defaultValue={c?.product_id ?? ""}>
          <option value="">—</option>
          {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
      </Field>
      <Field label="Plano"><Input name="plan" defaultValue={c?.plan ?? ""} maxLength={120} /></Field>
      <Field label="Valor mensal (Gs.)"><Input name="amount" inputMode="numeric" defaultValue={c ? String(c.amount) : ""} maxLength={14} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Início"><Input type="date" name="start_date" defaultValue={c?.start_date ?? today} required /></Field>
        <Field label="Dia do vencimento"><Input type="number" name="due_day" min={1} max={31} defaultValue={c?.due_day ?? Number(today.slice(8, 10))} required /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Tolerância (dias)" hint="Dias depois do vencimento antes de bloquear"><Input type="number" name="grace_days" min={0} max={30} defaultValue={c?.grace_days ?? DEFAULT_GRACE} required /></Field>
        <Field label="Primeiro vencimento" hint="Opcional. Para dar dias grátis ou acertar o dia que o cliente quer"><Input type="date" name="first_due" defaultValue={c?.first_due ?? ""} /></Field>
        <Field label="A mais no 1º vencimento (Gs.)" hint="Dias usados antes do 1º vencimento, cobrados junto. Negativo para descontar."><Input name="first_extra" inputMode="numeric" defaultValue={c?.first_extra ? String(c.first_extra) : ""} maxLength={14} placeholder="0" /></Field>
      </div>
      <Field label="ID no sistema" hint="Preenchido sozinho quando o cliente vem de um sistema"><Input name="external_id" defaultValue={c?.external_id ?? ""} maxLength={160} /></Field>
      {isAdmin && (
        <Field label="Instalação própria" hint="Sistema da própria empresa: sempre ativo, sem mensalidade, cobrança, comissão ou teste">
          <Select name="own_install" defaultValue={c?.own_install ? "1" : "0"} data-testid="client-own">
            <option value="0">Não</option>
            <option value="1">Sim</option>
          </Select>
        </Field>
      )}
      <Field label="Situação">
        <Select name="status" defaultValue={c?.status ?? "active"}>
          <option value="active">Ativo</option>
          <option value="paused">Pausado</option>
          <option value="canceled">Cancelado</option>
        </Select>
      </Field>
      <Field label="Contato"><Input name="contact_name" defaultValue={c?.contact_name ?? ""} maxLength={120} /></Field>
      <Field label="Telefone"><Input name="contact_phone" type="tel" defaultValue={c?.contact_phone ?? ""} maxLength={30} /></Field>
      <Field label="Cidade"><Input name="city" defaultValue={c?.city ?? ""} maxLength={80} /></Field>
      <Field label="Vendedor">
        <Select name="rep_id" defaultValue={c?.rep_id ?? ""}>
          <option value="">—</option>
          {reps.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </Select>
      </Field>
      <div className="sm:col-span-2"><Field label="Observações"><Input name="notes" defaultValue={c?.notes ?? ""} maxLength={1000} /></Field></div>
    </div>
  );
}

const FILTERS: [string, string][] = [["todos", "Ativos"], ["bloquear", "Para bloquear"], ["tolerancia", "Em tolerância"], ["vencendo", "Vencem em 7 dias"], ["teste", "Em teste"], ["propria", "Instalações próprias"], ["bloqueados", "Bloqueados"], ["emdia", "Em dia"], ["inativos", "Pausados/cancelados"]];
const BY_FILTER: Record<string, ChargeStage[]> = { bloquear: ["to_block"], tolerancia: ["grace"], vencendo: ["soon"], teste: ["trial"], propria: ["own"], bloqueados: ["blocked"], emdia: ["ok"], inativos: ["inactive"] };
const ORDER: Record<ChargeStage, number> = { to_block: 0, grace: 1, soon: 2, blocked: 3, ok: 4, trial: 5, own: 6, inactive: 7 };
const LOG_LABEL: Record<SalesClientLog["action"], string> = { blocked: "Bloqueado", unblocked: "Desbloqueado", paid: "Pago", unpaid: "Pagamento desfeito", system_blocked: "No sistema", system_unblocked: "No sistema", system_error: "Erro no sistema" };

/** Lembrete por WhatsApp (clientes no Paraguai: mensagem em espanhol). */
function waReminder(c: SalesClient, due: string, late: number) {
  const digits = (c.contact_phone ?? "").replace(/\D/g, "");
  if (digits.length < 8) return null;
  const phone = digits.startsWith("0") ? `595${digits.slice(1)}` : digits;
  const d = `${due.slice(8, 10)}/${due.slice(5, 7)}/${due.slice(0, 4)}`;
  const who = c.contact_name ? ` ${c.contact_name.split(" ")[0]}` : "";
  const txt = late > 0
    ? `Hola${who}, te escribimos de Araújo Tech Sistemas. El pago de ${c.business_name}${c.plan ? ` (plan ${c.plan})` : ""} venció el ${d}. ¿Nos avisás cuando lo hagas para que el sistema siga sin cortes? Gracias.`
    : `Hola${who}, te escribimos de Araújo Tech Sistemas. Te recordamos que el pago de ${c.business_name}${c.plan ? ` (plan ${c.plan})` : ""} vence el ${d}. ¡Gracias!`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(txt)}`;
}

export default async function Clients({ searchParams }: { searchParams: Promise<{ f?: string; sys?: string }> }) {
  const { supabase, isAdmin } = await requireSales();
  const sp = await searchParams;
  // Traz sozinho os clientes novos de todos os sistemas (no máximo a cada 10 minutos)
  let syncErr: string[] = [];
  let syncedNow: string | null = null;
  try {
    const r = await syncAll(supabase);
    syncErr = r.errors;
    if (!r.skipped && r.found) syncedNow = new Date().toISOString();
  } catch (e) {
    syncErr = [e instanceof Error ? e.message : "Erro ao buscar os clientes dos sistemas"];
  }
  const f = FILTERS.some(([k]) => k === sp.f) ? sp.f! : "todos";
  const [{ data: cs }, { data: pays }, { data: prods }, { data: reps }, { data: logs }, { data: syncs }] = await Promise.all([
    supabase.from("sales_clients").select("*").order("business_name").limit(2000),
    supabase.from("sales_client_payments").select("client_id, period, paid_at, amount, note").order("period").limit(20000),
    supabase.from("sales_products").select("*").order("sort").order("name"),
    supabase.from("sales_reps").select("id, name, active").order("name"),
    // Migração 26: se ainda não foi rodada, vem vazio
    supabase.from("sales_client_log").select("*").order("created_at", { ascending: false }).limit(3000),
    supabase.from("sales_sync").select("*"),
  ]);
  // Migração 30: se ainda não foi rodada, vem vazio (bloqueio automático desligado)
  const { data: cfgRow } = await supabase.from("sales_config").select("*").eq("id", 1).maybeSingle();
  const cfg = cfgRow as { auto_block: boolean; auto_last_run: string | null; auto_last_count: number; auto_last_error: string | null; updated_by: string | null } | null;
  const { data: planRows } = isAdmin ? await supabase.from("plans").select("id, name, public_listed").neq("id", "free").eq("active", true).order("sort_order") : { data: [] };
  // Migração 31: links de pagamento pendentes (sem a migração, vem vazio)
  const { data: chargeRows } = isAdmin ? await supabase.from("sales_charges").select("id, client_id, period, link, status, created_at").eq("status", "pending").not("link", "is", null).order("created_at", { ascending: false }).limit(2000) : { data: [] };
  const pendingCharge = new Map<string, { id: string; period: string; link: string; created_at: string }>();
  for (const r of (chargeRows ?? []) as { id: string; client_id: string; period: string; link: string; created_at: string }[]) if (!pendingCharge.has(`${r.client_id}|${String(r.period).slice(0, 10)}`)) pendingCharge.set(`${r.client_id}|${String(r.period).slice(0, 10)}`, r);
  const payOn = !!pagoparKeys();
  const [guiaCats, cPlans] = isAdmin && centralState() === "ok" ? await Promise.all([guiaCategoriesFull(), centralPlans()]) : [[], []];
  const plans = ((planRows ?? []) as { id: string; name: string; public_listed?: boolean }[]).filter((p) => p.public_listed !== false);
  const today = todayAsuncion();
  const products = (prods ?? []) as SalesProduct[];
  const prodName = new Map(products.map((p) => [p.id, p.name]));
  const paid = new Map<string, string[]>();
  const payRows = new Map<string, { period: string; paid_at: string; amount: number; note: string | null }[]>();
  for (const p of (pays ?? []) as { client_id: string; period: string; paid_at: string; amount: number; note: string | null }[]) {
    paid.set(p.client_id, [...(paid.get(p.client_id) ?? []), p.period]);
    payRows.set(p.client_id, [...(payRows.get(p.client_id) ?? []), p]);
  }
  const { data: ruleRows } = await supabase.from("sales_commission_rules").select("rep_id, pct, fixed");
  const ruleOf = new Map(((ruleRows ?? []) as { rep_id: string; pct: number | null; fixed: number | null }[]).map((r) => [r.rep_id, r]));
  const cfgCom = cfgRow as { commission_mode?: string; commission_pct?: number; commission_fixed?: number } | null;
  const comText = (c: SalesClient) => {
    if (!c.rep_id || !cfgCom?.commission_mode) return null;
    const r = ruleOf.get(c.rep_id);
    if (cfgCom.commission_mode === "fixed") return `Comissão do vendedor: ${fmtGs(Number(r?.fixed ?? cfgCom.commission_fixed ?? 0))} pelo cliente novo`;
    const pct = Number(r?.pct ?? cfgCom.commission_pct ?? 0);
    return `Comissão do vendedor: ${pct}% ${cfgCom.commission_mode === "first" ? "do 1º mês pago" : "de cada mensalidade paga"} (${fmtGs(Math.round((Number(c.amount) * pct) / 100))} por mês)`;
  };
  const comCfg = { mode: (cfgCom?.commission_mode ?? "recurring") as "recurring" | "first" | "fixed", pct: Number(cfgCom?.commission_pct ?? 10), fixed: Number(cfgCom?.commission_fixed ?? 0) };
  const comByPay = commissionByPayment((cs ?? []) as SalesClient[], (pays ?? []) as { client_id: string; period: string; amount: number; paid_at: string }[], comCfg, (ruleRows ?? []) as { rep_id: string; pct: number | null; fixed: number | null }[]);
  const expectedCom = (c: SalesClient, value: number) => {
    if (!c.rep_id || comCfg.mode !== "recurring") return 0;
    return Math.round((value * Number(ruleOf.get(c.rep_id)?.pct ?? comCfg.pct)) / 100);
  };
  const repName = new Map(((reps ?? []) as { id: string; name: string }[]).map((r) => [r.id, r.name]));
  const logOf = new Map<string, SalesClientLog[]>();
  for (const l of (logs ?? []) as SalesClientLog[]) logOf.set(l.client_id, [...(logOf.get(l.client_id) ?? []), l]);
  // Abas por sistema: Todos e cada sistema com clientes ativos (Guía, Vitrix, TORQ...)
  const allClients = (cs ?? []) as SalesClient[];
  const sysCount = new Map<string, number>();
  for (const x of allClients) if (x.product_id && x.status === "active") sysCount.set(x.product_id, (sysCount.get(x.product_id) ?? 0) + 1);
  // Sistemas principais sempre aparecem (mesmo sem clientes), na ordem; os outros entram quando têm clientes
  const MAIN = ["guia", "vitrix", "torq", "agenda", "pulpito", "caixa", "igreja"];
  const rank = (p: SalesProduct) => { const i = MAIN.indexOf(String((p as SalesProduct & { connector?: string | null }).connector ?? "")); return i < 0 ? 99 : i; };
  const sysTabs = products.filter((p) => rank(p) < 7 || sysCount.has(p.id) || p.id === sp.sys).sort((a, b) => rank(a) - rank(b) || (sysCount.get(b.id) ?? 0) - (sysCount.get(a.id) ?? 0));
  const all = ((cs ?? []) as SalesClient[]).filter((c) => !sp.sys || c.product_id === sp.sys).map((c) => {
    const list = paid.get(c.id) ?? [];
    const st = billingStatus(c, new Set(list), today);
    return { c, list, st, ch: chargeStage(c, st.days) };
  });
  const count = (k: ChargeStage) => all.filter((x) => x.ch.stage === k).length;
  const active = all.filter((x) => x.ch.stage !== "inactive");
  const shown = (f === "todos" ? active : all.filter((x) => BY_FILTER[f].includes(x.ch.stage))).sort((a, b) => ORDER[a.ch.stage] - ORDER[b.ch.stage] || a.st.due.localeCompare(b.st.due));
  const monthly = active.filter((x) => x.ch.stage !== "trial").reduce((s, x) => s + Number(x.c.amount), 0);
  const q = (k: string) => `/comercial/clientes?f=${k}${sp.sys ? `&sys=${sp.sys}` : ""}`;
  const review = ((cs ?? []) as SalesClient[]).filter((c) => c.needs_review && c.status === "active" && !c.trial_until).sort((a, b) => String(b.registered_at ?? "").localeCompare(String(a.registered_at ?? "")));
  const lastSync = ((syncs ?? []) as { connector: string; last_ok: string | null; last_error: string | null }[]);
  const lastOk = (lastSync.map((s) => s.last_ok).filter(Boolean).sort().pop() as string | undefined) ?? syncedNow ?? undefined;
  // Lembretes de hoje: vence em até 3 dias, em tolerância ou para bloquear, com WhatsApp
  const remind = active.filter((x) => ((x.ch.stage === "soon" && x.st.days <= 3) || x.ch.stage === "grace" || x.ch.stage === "to_block") && !x.c.needs_review)
    .map((x) => ({ ...x, wa: waReminder(x.c, x.st.due, x.ch.late) })).sort((a, b) => a.st.days - b.st.days);
  const toBlock = count("to_block");
  const blocked = count("blocked");

  return (
    <AdminPage title="Clientes e vencimentos" subtitle="Clientes que contrataram, de todos os sistemas. Mostra o próximo vencimento, a tolerância e quem já pode ser bloqueado.">
      <nav className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" aria-label="Sistemas" data-testid="client-sys-tabs">
        {[["", "Todos"] as const, ...sysTabs.map((t) => [t.id, t.name] as const)].map(([id, name]) => {
          const n = id ? sysCount.get(id) ?? 0 : allClients.filter((c) => c.status === "active").length;
          return (
            <Link key={id || "todos"} href={`/comercial/clientes?f=${f}${id ? `&sys=${id}` : ""}`} aria-current={(sp.sys ?? "") === id ? "page" : undefined}
              className={clsx("h-10 shrink-0 rounded-lg border px-3 text-sm font-semibold leading-10", (sp.sys ?? "") === id ? "border-brand bg-brand text-white" : "border-mist-200 bg-white text-graphite-700")} data-testid={`client-sys-${id || "todos"}`}>
              {name} <span className="font-normal opacity-80">{n}</span>
            </Link>
          );
        })}
      </nav>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[["Ativos", String(active.length), false], ["Receita mensal", fmtGs(monthly), false], ["Para bloquear", String(toBlock), toBlock > 0], ["Bloqueados", String(blocked), false]].map(([l, v, alert]) => (
          <div key={String(l)} className={clsx("rounded-xl border bg-white p-3.5", alert ? "border-red-300" : "border-mist-200")} data-testid={`client-kpi-${l}`}>
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-graphite-500">{l}</p>
            <p className={clsx("mt-1 text-[clamp(18px,5vw,22px)] font-semibold tabular-nums", alert && "text-red-700")}>{v}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map(([k, l]) => {
          const n = k === "todos" ? active.length : all.filter((x) => BY_FILTER[k].includes(x.ch.stage)).length;
          return (
            <Link key={k} href={q(k)} className={clsx("h-9 rounded-full border px-3 text-[13px] font-medium leading-9", f === k ? "border-graphite bg-graphite text-white" : k === "bloquear" && n ? "border-red-300 bg-white text-red-700" : "border-mist-200 bg-white text-graphite-600")} data-testid={`client-filter-${k}`}>
              {l} {n ? `(${n})` : ""}
            </Link>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-mist-200 bg-white p-3 text-sm" data-testid="client-sync">
        <span className="text-graphite-600">
          Clientes dos sistemas: {lastOk ? `buscados em ${fmtDateTime(lastOk, "pt")}` : "ainda não buscados"}
          {centralState() === "missing" && " · Vitrix, Guía, Agenda e os outros da Central entram quando a chave do Firebase estiver na Vercel"}
          {centralState() === "ok" && " · TORQ e Central Araújo Tech (Vitrix, Guía, Agenda e outros)"}
        </span>
        <span className="ml-auto"><QuickAction tone="ghost" label="Buscar agora" action={syncClientsNow} testId="client-sync-now" /></span>
        {centralState() === "invalid" && <p className="w-full text-xs text-red-700" data-testid="client-sync-key">A chave do Firebase está na Vercel, mas não deu para ler: confira se copiou o texto inteiro do arquivo .json, do {"{"} até o {"}"}.</p>}
        {syncErr.length > 0 && <p className="w-full text-xs text-red-700" data-testid="client-sync-error">{syncErr.join(" · ")}</p>}
      </div>

      <section className="space-y-2 rounded-xl border border-mist-200 bg-white p-4" data-testid="client-auto">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-semibold">Bloqueio automático</h2>
          <Badge tone={cfg?.auto_block ? "ok" : undefined}>{cfg ? (cfg.auto_block ? "Ligado" : "Desligado") : "Falta a migração 30"}</Badge>
          {isAdmin && cfg && (
            <span className="ml-auto"><QuickAction tone={cfg.auto_block ? "ghost" : undefined} label={cfg.auto_block ? "Desligar" : "Ligar"} action={setAutoBlock.bind(null, !cfg.auto_block)} testId="client-auto-toggle" /></span>
          )}
        </div>
        <p className="text-sm text-graphite-600">
          {cfg?.auto_block ? "Todo dia às 8h o painel bloqueia sozinho quem passou da tolerância, também no sistema do cliente." : "Desligado: ninguém é bloqueado sozinho. Você bloqueia pelo botão de cada cliente."}
          {cfg?.auto_last_run ? ` Última rotina: ${fmtDateTime(cfg.auto_last_run, "pt")} · ${cfg.auto_last_count} bloqueado(s).` : ""}
        </p>
        {cfg?.auto_last_error && <p className="text-xs text-red-700">{cfg.auto_last_error}</p>}
      </section>

      {remind.length > 0 && (
        <section className="space-y-2 rounded-xl border border-amber-300 bg-white p-4" data-testid="client-remind">
          <h2 className="font-semibold">Lembretes de hoje ({remind.length})</h2>
          <p className="text-sm text-graphite-600">Vencem em até 3 dias ou já venceram. Toque para mandar o lembrete pronto no WhatsApp.</p>
          <ul className="divide-y divide-mist-200">
            {remind.map(({ c, st, ch, wa }) => (
              <li key={c.id} className="flex flex-wrap items-center gap-2 py-2" data-testid="client-remind-row">
                <span className="min-w-0 flex-1">
                  <b>{c.business_name}</b>
                  <span className="block text-xs text-graphite-600">{ch.late > 0 ? `${ch.late} dia(s) de atraso` : st.days === 0 ? "Vence hoje" : `Vence em ${st.days} dia(s)`} · {fmtGs(amountFor(c, st.period))}</span>
                </span>
                {wa ? <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center rounded-lg bg-[#1F8F4E] px-3 text-sm font-medium text-white" data-testid="client-remind-wa">WhatsApp</a>
                  : <span className="text-xs text-graphite-500">Sem WhatsApp cadastrado</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {review.length > 0 && (
        <section className="space-y-2.5 rounded-xl border border-brand/40 bg-white p-4" data-testid="client-review">
          <h2 className="font-semibold">Novos clientes dos sistemas: confirme o valor ({review.length})</h2>
          <p className="text-sm text-graphite-600">Apareceram sozinhos. Confira o valor, o dia de vencimento e o primeiro vencimento (os dias até ele ficam grátis).</p>
          {review.map((c) => (
            <div key={c.id} className="rounded-lg border border-mist-200 p-3" data-testid="client-review-row">
              <p className="font-semibold">{c.business_name}</p>
              <p className="text-sm text-graphite-600">
                {[isConnector(c.source) ? CONNECTOR_LABEL[c.source] : prodName.get(c.product_id ?? ""), c.plan, c.registered_at ? `cadastrado em ${fmtDateShort(c.registered_at, "pt")}` : null].filter(Boolean).join(" · ")}
              </p>
              <div className="mt-2">
                <AdminForm action={confirmClient} submitLabel="Confirmar">
                  <input type="hidden" name="id" value={c.id} />
                  <div className="grid grid-cols-3 gap-2">
                    <Field label="Valor (Gs.)"><Input name="amount" inputMode="numeric" defaultValue={Number(c.amount) > 0 ? String(c.amount) : ""} required maxLength={14} /></Field>
                    <Field label="Dia venc."><Input type="number" name="due_day" min={1} max={31} defaultValue={c.due_day} required /></Field>
                    <Field label="1º venc."><Input type="date" name="first_due" defaultValue={c.first_due ?? ""} required /></Field>
                  </div>
                </AdminForm>
              </div>
            </div>
          ))}
        </section>
      )}

      {isAdmin && (
        <details className="rounded-xl border border-brand/30 bg-white p-4" data-testid="access-box">
          <summary className="cursor-pointer text-sm font-semibold" data-testid="access-open">Criar acesso em um sistema</summary>
          <p className="mt-1 text-sm text-graphite-600">Cria o cliente no sistema e já deixa o valor e o vencimento aqui no painel.</p>
          <div className="mt-4"><CreateAccessForm plans={plans} defaultDue={addDaysIso(today, 7)} today={today} direct={centralState() === "ok"} ramos={VITRIX_RAMOS} guiaCats={guiaCats} centralPlans={cPlans} reps={((reps ?? []) as { id: string; name: string; active?: boolean }[]).filter((r) => r.active !== false)} /></div>
        </details>
      )}

      <details className="rounded-xl border border-mist-200 bg-white p-4">
        <summary className="cursor-pointer text-sm font-semibold" data-testid="client-new">Cadastrar cliente (ex.: quem já anuncia na Guía)</summary>
        <div className="mt-4"><AdminForm action={saveClient} submitLabel="Cadastrar cliente"><ClientFields products={products} reps={(reps ?? []) as { id: string; name: string }[]} today={today} isAdmin={isAdmin} /></AdminForm></div>
      </details>

      <div className="space-y-2.5" data-testid="client-list">
        {shown.map(({ c, list, st, ch }) => {
          const lastPaid = list[list.length - 1];
          const wa = ["soon", "grace", "to_block", "blocked"].includes(ch.stage) ? waReminder(c, st.due, ch.late) : null;
          const hist = logOf.get(c.id) ?? [];
          return (
            <section key={c.id} className={clsx("rounded-xl border bg-white p-4", ch.stage === "to_block" || ch.stage === "blocked" ? "border-red-300" : ch.stage === "grace" ? "border-orange-300" : ch.stage === "soon" ? "border-amber-300" : "border-mist-200")} data-testid="client-row" data-stage={ch.stage}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold">{c.business_name}</p>
                  <p className="text-sm text-graphite-600">{[prodName.get(c.product_id ?? ""), c.plan, c.amount ? `${fmtGs(Number(c.amount))}/mês` : null].filter(Boolean).join(" · ")}</p>
                  <p className="text-xs text-graphite-500" data-testid="client-since">Cliente desde {fmtDateShort(`${String(c.start_date).slice(0, 10)}T12:00:00-03:00`, "pt")}{c.rep_id ? ` · vendedor: ${repName.get(c.rep_id) ?? "—"}` : " · venda da empresa"}</p>
                </div>
                <div className="flex flex-wrap gap-1" data-testid="client-badge">
                  {ch.stage === "inactive" ? <Badge>{c.status === "paused" ? "Pausado" : "Cancelado"}</Badge>
                    : ch.stage === "blocked" ? <Badge tone="bad">Bloqueado</Badge>
                    : ch.stage === "to_block" ? <Badge tone="bad">Para bloquear · {ch.late} dia(s) de atraso</Badge>
                    : ch.stage === "grace" ? <Badge tone="warn">Em tolerância · dia {ch.late} de {ch.grace}</Badge>
                    : ch.stage === "own" ? <Badge tone="brand">Instalação própria</Badge>
                    : ch.stage === "trial" ? <Badge tone={String(c.trial_until) < today ? "warn" : "brand"}>{String(c.trial_until) < today ? "Teste acabou · falta cobrar" : String(c.trial_until) === today ? "Teste termina hoje" : `Em teste até ${fmtDateShort(`${String(c.trial_until).slice(0, 10)}T12:00:00-03:00`, "pt")}`}</Badge>
                    : ch.stage === "soon" ? <Badge tone="warn">{st.days === 0 ? "Vence hoje" : `Vence em ${st.days} dia(s)`}</Badge>
                    : <Badge tone="ok">Em dia</Badge>}
                  {c.needs_review && <Badge tone="brand">Falta confirmar</Badge>}
                  {c.demo && <Badge>Exemplo</Badge>}
                </div>
              </div>
              {ch.stage === "own" && (
                <p className="mt-2 text-sm text-graphite-600" data-testid="client-own-info">Instalação própria: sempre ativa, sem mensalidade, cobrança nem comissão.</p>
              )}
              {ch.stage === "trial" ? (
                <p className="mt-2 text-sm" data-testid="client-trial">
                  Em teste até <b>{fmtDateShort(`${String(c.trial_until).slice(0, 10)}T12:00:00-03:00`, "pt")}</b>. Não entra na cobrança nem no bloqueio. Quando terminar o teste, coloque o valor: a 1ª mensalidade é cobrada no dia e a 2ª vence 30 dias depois.
                </p>
              ) : ch.stage === "own" || (ch.stage === "blocked" && c.own_install) ? null : (
              <p className="mt-2 text-sm" data-testid="client-due">
                Vence todo dia {c.due_day} · próximo em aberto: <b>{fmtDateShort(`${st.due}T12:00:00-03:00`, "pt")}</b> ({monthLabel(st.period)}) · tolerância de {ch.grace} dia(s)
                {st.openMonths > 1 && <span className="text-red-700"> · {st.openMonths} meses em aberto</span>}
                {amountFor(c, st.period) !== Number(c.amount) && (
                  <span className="block text-graphite-600" data-testid="client-first-extra">
                    1º vencimento: <b>{fmtGs(amountFor(c, st.period))}</b> (mensalidade {Number(c.first_extra) > 0 ? "+" : "−"} {fmtGs(Math.abs(Number(c.first_extra)))} dos dias até o dia {c.due_day})
                  </span>
                )}
              </p>
              )}
              {(c.source === "pulpito" || c.source === "igreja") && (/^mp-[0-9a-f]{24}$/.test(String(c.link_ref ?? "")) ? (
                <p className="mt-1 text-xs text-[#1F8F4E]" data-testid="client-pulpito-ok">Conta do Meu Púlpito ligada: bloquear e liberar chegam ao app.</p>
              ) : (
                <div className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3" data-testid="client-pulpito-link">
                  <p className="text-sm font-semibold">Ligar à conta do Meu Púlpito</p>
                  <p className="mb-2 text-xs text-graphite-600">Sem isso, bloquear só muda o cadastro na Central e o app continua funcionando.</p>
                  {isAdmin ? (
                    <AdminForm action={linkPulpitoClient} submitLabel="Ligar conta">
                      <input type="hidden" name="id" value={c.id} />
                      <Field label="E-mail com que o cliente entra no app"><Input name="acct" type="email" required maxLength={160} placeholder="pastor@exemplo.com" data-testid="pulpito-acct" /></Field>
                    </AdminForm>
                  ) : <p className="text-xs text-graphite-600">Peça para o dono ligar a conta.</p>}
                </div>
              ))}
              {isAdmin && ch.stage === "trial" && (
                <div className="mt-3 rounded-lg border border-brand/30 p-3" data-testid="client-trial-end">
                  <p className="mb-2 text-sm font-semibold">Terminar teste</p>
                  <AdminForm action={endClientTrial} submitLabel="Terminar teste">
                    <input type="hidden" name="id" value={c.id} />
                    <div className="grid grid-cols-2 gap-2">
                      <Field label="Valor por mês (Gs.)"><Input name="amount" inputMode="numeric" required defaultValue={Number(c.amount) > 0 ? String(c.amount) : ""} maxLength={14} data-testid="trial-amount" /></Field>
                      <Field label="Cobrado hoje (Gs.)" hint="A 1ª mensalidade. Deixe 0 se ainda não cobrou."><Input name="paid" inputMode="numeric" defaultValue={Number(c.amount) > 0 ? String(c.amount) : ""} maxLength={14} data-testid="trial-paid" /></Field>
                    </div>
                  </AdminForm>
                </div>
              )}
              {ch.stage === "blocked" && (
                <p className="mt-1 text-sm text-red-700" data-testid="client-blocked-info">
                  Bloqueado {c.blocked_at ? `em ${fmtDateTime(c.blocked_at, "pt")}` : ""}{c.blocked_by ? ` por ${c.blocked_by}` : ""}{c.block_reason ? ` · ${c.block_reason}` : ""}.
                  {!c.source && <span className="block text-xs text-graphite-500">Este cliente não está ligado a um sistema: o bloqueio fica só registrado aqui.</span>}
                </p>
              )}
              {c.sync_state === "error" && (
                <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-red-50 p-2 text-sm text-red-800" data-testid="client-sync-fail">
                  <span>Não chegou ao sistema: {c.sync_error}</span>
                  <QuickAction tone="ghost" label="Tentar de novo" action={retryClientSystem.bind(null, c.id)} testId="client-sync-retry" />
                </div>
              )}
              {c.status === "active" && ch.stage === "blocked" && (c.trial_until || c.own_install) && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <QuickAction tone="ghost" label="Desbloquear" action={unblockClient.bind(null, c.id)} testId="client-unblock" />
                </div>
              )}
              {isAdmin && c.status === "active" && !c.blocked_at && ch.stage !== "to_block" && (
                <details className="mt-2 text-sm" data-testid="client-block-now-box">
                  <summary className="cursor-pointer text-graphite-500">Bloquear agora</summary>
                  <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-red-50 p-2">
                    <span className="text-red-800">Bloqueia já{c.source ? ", também no sistema," : ""} mesmo sem atraso. Desbloquear devolve o acesso.</span>
                    <QuickAction label="Confirmar bloqueio" action={blockClientNow.bind(null, c.id)} testId="client-block-now" />
                  </div>
                </details>
              )}
              {c.status === "active" && ch.stage !== "trial" && ch.stage !== "own" && !(ch.stage === "blocked" && (c.trial_until || c.own_install)) && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <QuickAction label={`Marcar pago ${monthLabel(st.period)}`} action={markClientPaid.bind(null, c.id, st.period)} testId="client-pay" />
                  {ch.stage === "to_block" && <QuickAction label="Bloquear" action={blockClient.bind(null, c.id)} testId="client-block" />}
                  {ch.stage === "blocked" && <QuickAction tone="ghost" label="Desbloquear" action={unblockClient.bind(null, c.id)} testId="client-unblock" />}
                  {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center rounded-lg border border-mist-200 px-3 text-sm font-medium" data-testid="client-wa">Lembrar por WhatsApp</a>}
                  {lastPaid && <QuickAction tone="ghost" label={`Desfazer pago ${monthLabel(lastPaid)}`} action={unmarkClientPaid.bind(null, c.id, lastPaid)} testId="client-unpay" />}
                </div>
              )}
              {isAdmin && c.status === "active" && ch.stage !== "trial" && Number(c.amount) > 0 && !c.demo && (
                <div className="mt-2">
                  {(() => {
                    const pc = pendingCharge.get(`${c.id}|${st.period}`);
                    const cx = c as SalesClient & { billing_doc?: string | null; billing_email?: string | null };
                    return <PayLinkBox clientId={c.id} monthLabel={monthLabel(st.period)} doc={cx.billing_doc ?? null} email={cx.billing_email ?? null} pending={pc ? { id: pc.id, link: pc.link, created: pc.created_at } : null} configured={payOn} />;
                  })()}
                </div>
              )}
              <details className="mt-2">
                <summary className="cursor-pointer text-sm text-graphite-600">Editar e histórico</summary>
                <div className="mt-3"><AdminForm action={saveClient} submitLabel="Salvar"><ClientFields c={c} products={products} reps={(reps ?? []) as { id: string; name: string }[]} today={today} isAdmin={isAdmin} /></AdminForm></div>
                {c.deal_id && <Link href={`/comercial/negocio/${c.deal_id}`} className="mt-2 inline-block text-sm text-brand underline">Ver negócio e histórico de vendas</Link>}
                {(() => {
                  const led = monthlyLedger(c, payRows.get(c.id) ?? [], today);
                  if (!led.length) return null;
                  const ST = { paid: ["Pago", "text-[#1F8F4E]"], pending: ["Pendente", "text-graphite-600"], late: ["Atrasado", "text-red-700"] } as const;
                  return (
                    <div className="mt-3" data-testid="client-ledger">
                      <p className="text-sm font-semibold">Histórico de mensalidades</p>
                      <p className="text-xs text-graphite-600">Vendedor: {c.rep_id ? repName.get(c.rep_id) ?? "—" : "venda direta da empresa"}{comText(c) ? ` · ${comText(c)}` : ""}</p>
                      <div className="mt-1 overflow-x-auto">
                        <table className="w-full min-w-[520px] text-left text-sm">
                          <thead className="text-xs text-graphite-500"><tr><th className="py-1 pr-2 font-medium">Mês</th><th className="pr-2 font-medium">Vencimento</th><th className="pr-2 font-medium">Valor</th><th className="pr-2 font-medium">Pago em</th><th className="pr-2 font-medium">Situação</th><th className="font-medium">Comissão</th></tr></thead>
                          <tbody className="divide-y divide-mist-200">
                            {led.slice(0, 36).map((r) => {
                              const com = comByPay.get(`${c.id}|${r.period}`);
                              const exp = c.rep_id && r.status !== "paid" ? expectedCom(c, r.amount) : 0;
                              return (
                                <tr key={r.period} data-testid="ledger-row" data-status={r.status}>
                                  <td className="py-1 pr-2">{monthLabel(r.period)}{r.note ? <span className="block text-xs text-graphite-500">{r.note}</span> : null}</td>
                                  <td className="pr-2 tabular-nums">{fmtDateShort(`${r.due}T12:00:00-03:00`, "pt")}</td>
                                  <td className="pr-2 tabular-nums">{fmtGs(r.paidAmount ?? r.amount)}</td>
                                  <td className="pr-2 tabular-nums">{r.paidAt ? fmtDateShort(r.paidAt, "pt") : "—"}</td>
                                  <td className={clsx("pr-2 font-medium", ST[r.status][1])}>{ST[r.status][0]}</td>
                                  <td className="tabular-nums">{com ? fmtGs(com.value) : exp ? <span className="text-graphite-500">{fmtGs(exp)} (a gerar)</span> : "—"}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                      <p className="mt-1 text-xs text-graphite-500">Total recebido: {fmtGs((payRows.get(c.id) ?? []).reduce((s2, p) => s2 + Number(p.amount), 0))}{st.openMonths > 0 && st.days < 0 ? ` · em atraso: ${st.openMonths} mês(es), ${-st.days} dia(s)` : ""}</p>
                    </div>
                  );
                })()}
                {hist.length > 0 && (
                  <ul className="mt-3 space-y-1 text-sm text-graphite-600" data-testid="client-history">
                    {hist.slice(0, 12).map((l) => (
                      <li key={l.id}><b>{LOG_LABEL[l.action]}</b> · {fmtDateTime(l.created_at, "pt")}{l.actor_name ? ` · ${l.actor_name}` : ""}{l.detail ? ` · ${l.detail}` : ""}</li>
                    ))}
                  </ul>
                )}
              </details>
            </section>
          );
        })}
        {!shown.length && <p className="rounded-xl border border-dashed border-mist-200 bg-white px-6 py-10 text-center text-graphite-600">Nenhum cliente aqui.</p>}
      </div>
    </AdminPage>
  );
}

function addDaysIso(d: string, n: number) {
  const t = new Date(`${d}T12:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}
