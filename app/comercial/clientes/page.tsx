import clsx from "clsx";
import { AdminPage, Badge } from "@/components/admin/ui";
import { AdminForm } from "@/components/admin/forms";
import { QuickAction } from "@/components/admin/sales-forms";
import { Field, Input, Select } from "@/components/ui/field";
import Link from "@/components/app/app-link";
import { requireSales } from "@/lib/sales-auth";
import { markClientPaid, saveClient, unmarkClientPaid } from "@/app/actions/sales";
import { billingStatus, todayAsuncion, type SalesClient, type SalesProduct } from "@/lib/sales";
import { fmtDateShort, fmtGs } from "@/lib/sales-labels";

export const metadata = { title: "Clientes e vencimentos" };
export const dynamic = "force-dynamic";

const monthLabel = (period: string) => new Intl.DateTimeFormat("pt-BR", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${period}T12:00:00Z`)).replace(".", "");

function ClientFields({ c, products, reps, today }: { c?: SalesClient; products: SalesProduct[]; reps: { id: string; name: string }[]; today: string }) {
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

export default async function Clients({ searchParams }: { searchParams: Promise<{ f?: string; sys?: string }> }) {
  const { supabase } = await requireSales();
  const sp = await searchParams;
  const f = ["atrasados", "vencendo", "emdia", "inativos"].includes(sp.f ?? "") ? sp.f! : "todos";
  const [{ data: cs }, { data: pays }, { data: prods }, { data: reps }] = await Promise.all([
    supabase.from("sales_clients").select("*").order("business_name").limit(2000),
    supabase.from("sales_client_payments").select("client_id, period, paid_at").order("period").limit(20000),
    supabase.from("sales_products").select("*").order("sort").order("name"),
    supabase.from("sales_reps").select("id, name").order("name"),
  ]);
  const today = todayAsuncion();
  const products = (prods ?? []) as SalesProduct[];
  const prodName = new Map(products.map((p) => [p.id, p.name]));
  const paid = new Map<string, string[]>();
  for (const p of (pays ?? []) as { client_id: string; period: string }[]) paid.set(p.client_id, [...(paid.get(p.client_id) ?? []), p.period]);
  const all = ((cs ?? []) as SalesClient[]).filter((c) => !sp.sys || c.product_id === sp.sys).map((c) => {
    const list = paid.get(c.id) ?? [];
    return { c, list, st: billingStatus(c, new Set(list), today) };
  });
  const active = all.filter((x) => x.c.status === "active");
  const late = active.filter((x) => x.st.days < 0);
  const soon = active.filter((x) => x.st.days >= 0 && x.st.days <= 7);
  const shown = (f === "atrasados" ? late : f === "vencendo" ? soon : f === "emdia" ? active.filter((x) => x.st.days > 7) : f === "inativos" ? all.filter((x) => x.c.status !== "active") : active).sort((a, b) => a.st.due.localeCompare(b.st.due));
  const monthly = active.reduce((s, x) => s + Number(x.c.amount), 0);
  const q = (k: string) => `/comercial/clientes?f=${k}${sp.sys ? `&sys=${sp.sys}` : ""}`;

  return (
    <AdminPage title="Clientes e vencimentos" subtitle="Clientes que contrataram. Mostra o próximo vencimento de cada um; marque como pago quando receber.">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[["Ativos", String(active.length)], ["Receita mensal", fmtGs(monthly)], ["Vencem em 7 dias", String(soon.length)], ["Atrasados", String(late.length)]].map(([l, v]) => (
          <div key={l} className={clsx("rounded-xl border bg-white p-3.5", l === "Atrasados" && late.length ? "border-red-300" : "border-mist-200")}>
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-graphite-500">{l}</p>
            <p className={clsx("mt-1 text-[clamp(18px,5vw,22px)] font-semibold tabular-nums", l === "Atrasados" && late.length && "text-red-700")}>{v}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {[["todos", "Ativos"], ["atrasados", "Atrasados"], ["vencendo", "Vencem em 7 dias"], ["emdia", "Em dia"], ["inativos", "Pausados/cancelados"]].map(([k, l]) => (
          <Link key={k} href={q(k)} className={clsx("h-9 rounded-full border px-3 text-[13px] font-medium leading-9", f === k ? "border-graphite bg-graphite text-white" : "border-mist-200 bg-white text-graphite-600")}>{l}</Link>
        ))}
        <form className="ml-auto flex gap-2">
          <input type="hidden" name="f" value={f} />
          <select name="sys" defaultValue={sp.sys ?? ""} className="h-9 rounded-lg border border-mist-200 bg-white px-2 text-[13px]">
            <option value="">Todos os sistemas</option>
            {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <button className="h-9 rounded-lg bg-graphite px-3 text-[13px] font-semibold text-white">Filtrar</button>
        </form>
      </div>

      <details className="rounded-xl border border-mist-200 bg-white p-4">
        <summary className="cursor-pointer text-sm font-semibold" data-testid="client-new">Cadastrar cliente (ex.: quem já anuncia na Guía)</summary>
        <div className="mt-4"><AdminForm action={saveClient} submitLabel="Cadastrar cliente"><ClientFields products={products} reps={(reps ?? []) as { id: string; name: string }[]} today={today} /></AdminForm></div>
      </details>

      <div className="space-y-2.5" data-testid="client-list">
        {shown.map(({ c, list, st }) => {
          const lastPaid = list[list.length - 1];
          const state = c.status !== "active" ? null : st.days < 0 ? "late" : st.days <= 7 ? "soon" : "ok";
          return (
            <section key={c.id} className={clsx("rounded-xl border bg-white p-4", state === "late" ? "border-red-300" : state === "soon" ? "border-amber-300" : "border-mist-200")} data-testid="client-row">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold">{c.business_name}</p>
                  <p className="text-sm text-graphite-600">{[prodName.get(c.product_id ?? ""), c.plan, c.amount ? `${fmtGs(Number(c.amount))}/mês` : null].filter(Boolean).join(" · ")}</p>
                </div>
                <div className="flex flex-wrap gap-1">
                  {c.status !== "active" ? <Badge>{c.status === "paused" ? "Pausado" : "Cancelado"}</Badge> : state === "late" ? <Badge tone="bad">Atrasado {-st.days} dia(s)</Badge> : state === "soon" ? <Badge tone="warn">{st.days === 0 ? "Vence hoje" : `Vence em ${st.days} dia(s)`}</Badge> : <Badge tone="ok">Em dia</Badge>}
                  {c.demo && <Badge>Exemplo</Badge>}
                </div>
              </div>
              <p className="mt-2 text-sm" data-testid="client-due">
                Vence todo dia {c.due_day} · próximo em aberto: <b>{fmtDateShort(`${st.due}T12:00:00-03:00`, "pt")}</b> ({monthLabel(st.period)})
                {st.openMonths > 1 && <span className="text-red-700"> · {st.openMonths} meses em aberto</span>}
              </p>
              {c.status === "active" && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <QuickAction label={`Marcar pago ${monthLabel(st.period)}`} action={markClientPaid.bind(null, c.id, st.period)} testId="client-pay" />
                  {lastPaid && <QuickAction tone="ghost" label={`Desfazer pago ${monthLabel(lastPaid)}`} action={unmarkClientPaid.bind(null, c.id, lastPaid)} testId="client-unpay" />}
                </div>
              )}
              <details className="mt-2">
                <summary className="cursor-pointer text-sm text-graphite-600">Editar{c.deal_id ? "" : ""}</summary>
                <div className="mt-3"><AdminForm action={saveClient} submitLabel="Salvar"><ClientFields c={c} products={products} reps={(reps ?? []) as { id: string; name: string }[]} today={today} /></AdminForm></div>
                {c.deal_id && <Link href={`/comercial/negocio/${c.deal_id}`} className="mt-2 inline-block text-sm text-brand underline">Ver negócio e histórico</Link>}
              </details>
            </section>
          );
        })}
        {!shown.length && <p className="rounded-xl border border-dashed border-mist-200 bg-white px-6 py-10 text-center text-graphite-600">Nenhum cliente aqui.</p>}
      </div>
    </AdminPage>
  );
}
