import Link from "@/components/app/app-link";
import { Clock3, Hourglass, UserCheck, UserPlus, Users } from "lucide-react";
import { AdminPage, Stat, Table } from "@/components/admin/ui";
import { aiPrices, money, num, requireAdmin } from "@/lib/admin";

interface Metrics {
  users_total: number;
  users_new_30d: number;
  workshop_accounts?: number;
  mechanics: number;
  suspended: number;
  workshops: number;
  service_orders_month: number;
  conversations_total: number;
  diagnoses_total: number;
  diagnoses_month: number;
  replies_month: number;
  transcriptions_month: number;
  reports_month: number;
  diagnosis_runs_month: number;
  input_tokens_month: number;
  output_tokens_month: number;
  audio_seconds_month: number;
  photos_stored: number;
  recordings_stored: number;
  subscriptions_by_plan: Record<string, number>;
  subscriptions_active: number;
  subscriptions_past_due: number;
  subscriptions_pending: number;
  payments_pending: number;
  revenue_month: Record<string, number>;
  revenue_12m: { month: string; currency: string; total: number }[];
  tickets_open: number;
  errors_24h: number;
}

export const metadata = { title: "Visão geral" };

export default async function AdminHome() {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc("admin_metrics");
  if (error || !data) {
    return (
      <AdminPage title="Visão geral">
        <p className="rounded-xl border border-red-200 bg-white p-6 text-sm text-red-800">Não foi possível carregar as métricas: {error?.message}</p>
      </AdminPage>
    );
  }
  const m = data as Metrics;
  // Falhas de configuração da IA (crédito, chave, modelo) nas últimas 24 h: o serviço fica indisponível para os clientes
  const { data: aiErrors } = await supabase
    .from("app_events")
    .select("message, created_at")
    .eq("source", "ia")
    .eq("level", "error")
    .gte("created_at", new Date(Date.now() - 86400000).toISOString())
    .order("created_at", { ascending: false })
    .limit(20);
  const aiAlert = (aiErrors ?? []) as { message: string; created_at: string }[];
  const p = aiPrices();
  const aiCost = (m.input_tokens_month / 1e6) * p.inputPerMTok + (m.output_tokens_month / 1e6) * p.outputPerMTok + (m.audio_seconds_month / 60) * p.transcribePerMinute;
  const revenueMonth = Object.entries(m.revenue_month);
  const plans = Object.keys(m.subscriptions_by_plan ?? {}).sort();
  // Custo da IA por diagnóstico e por cliente (migração 17); sem a função, a seção não aparece
  const { data: costData } = await supabase.rpc("admin_ai_costs", { p_days: 30 });
  const costs = (costData ?? null) as AiCosts | null;
  // Acompanhamento comercial (migração 23; sem ela, aparece zerado)
  const [{ data: trialData }, { count: draftCount }] = await Promise.all([
    supabase.rpc("admin_trials"),
    supabase.from("admin_customer_drafts").select("id", { count: "exact", head: true }),
  ]);
  const trials = (trialData ?? []) as { days_left: number }[];
  const trialsSoon = trials.filter((t) => t.days_left <= 3).length;
  const drafts = draftCount ?? 0;

  return (
    <AdminPage
      title="Visão geral"
      subtitle="Números reais do banco de dados. Conteúdo de conversas não é exibido aqui."
      actions={
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <Link href="/admin/usuarios/novo" className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-dark" data-testid="home-new-customer">
            <UserPlus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            Novo cliente
          </Link>
          <Link href="/admin/usuarios" className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-mist-200 bg-white px-4 text-sm font-semibold text-graphite hover:border-graphite-500" data-testid="home-users">
            <Users className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            Usuários
          </Link>
        </div>
      }
    >
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3" data-testid="home-followup">
        {[
          { href: "/admin/testes", label: "Testes em andamento", value: trials.length, hint: trialsSoon ? `${trialsSoon} terminam em até 3 dias` : "Nenhum vencendo", warn: trialsSoon > 0, Icon: Hourglass },
          { href: "/admin/usuarios/pendentes", label: "Cadastros pendentes", value: drafts, hint: drafts ? "Faltam dados para criar a conta" : "Tudo em dia", warn: drafts > 0, Icon: Clock3 },
          { href: "/admin/acompanhamento", label: "Acompanhamento", value: null, hint: "Quem precisa de ajuda para começar", warn: false, Icon: UserCheck },
        ].map(({ href, label, value, hint, warn, Icon }) => (
          <Link key={href} href={href} className={`flex items-center gap-4 rounded-xl border bg-white p-4 hover:border-graphite-500 sm:p-5 ${warn ? "border-amber-300" : "border-mist-200"}`}>
            <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border ${warn ? "border-amber-200 text-amber-700" : "border-mist-200 text-graphite-600"}`}>
              <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-medium text-graphite-600">{label}</span>
              {value !== null && <span className="block text-2xl font-semibold tabular-nums">{value}</span>}
              <span className={`block text-xs ${warn ? "text-amber-800" : "text-graphite-500"}`}>{hint}</span>
            </span>
          </Link>
        ))}
      </section>

      {aiAlert.length > 0 && (
        <Link href="/admin/registros" data-testid="ai-alert" className="block rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900 hover:border-red-300">
          <strong className="block">A inteligência artificial falhou {aiAlert.length === 20 ? "20 vezes ou mais" : aiAlert.length === 1 ? "1 vez" : `${aiAlert.length} vezes`} nas últimas 24 horas.</strong>
          <span className="mt-1 block">{aiAlert[0].message}</span>
          <span className="mt-1 block text-xs text-red-800">Enquanto isso não for resolvido, os clientes veem o assistente como indisponível. Toque para ver os registros.</span>
        </Link>
      )}
      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label="Usuários" value={num(m.users_total)} hint={`${num(m.users_new_30d)} nos últimos 30 dias`} />
        <Stat label="Mecânicos / oficinas" value={`${num(m.mechanics)} / ${num(m.workshop_accounts ?? 0)}`} hint={m.suspended ? `${m.suspended} suspenso(s)` : undefined} />
        <Stat label="Oficinas" value={num(m.workshops)} hint={`${num(m.service_orders_month)} OS no mês`} />
        <Stat label="Diagnósticos" value={num(m.diagnoses_total)} hint={`${num(m.diagnoses_month)} no mês · ${num(m.conversations_total)} conversas`} />
      </section>

      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label="Assinaturas ativas" value={num(m.subscriptions_active)} tone="brand" hint={plans.length ? plans.map((id) => `${id === "plus" ? "START" : id.toUpperCase()}: ${m.subscriptions_by_plan[id] ?? 0}`).join(" · ") : undefined} />
        <Stat label="Em atraso" value={num(m.subscriptions_past_due)} tone={m.subscriptions_past_due ? "warn" : undefined} />
        <Link href="/admin/cobrancas?status=pending">
          <Stat label="Cobranças pendentes" value={num(m.payments_pending)} tone={m.payments_pending ? "warn" : undefined} hint={`${num(m.subscriptions_pending)} pedido(s) novo(s)`} />
        </Link>
        <Stat
          label="Faturamento do mês"
          value={revenueMonth.length ? revenueMonth.map(([c, v]) => money(Number(v), c)).join(" + ") : money(0)}
          hint="Pagamentos confirmados"
        />
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-mist-200 bg-white p-6">
          <h2 className="font-semibold">Consumo da inteligência artificial (mês)</h2>
          <dl className="mt-4 grid grid-cols-2 gap-4 text-sm">
            <div><dt className="text-graphite-500">Respostas do assistente</dt><dd className="mt-1 tabular-nums text-lg">{num(m.replies_month)}</dd></div>
            <div><dt className="text-graphite-500">Fichas de diagnóstico</dt><dd className="mt-1 tabular-nums text-lg">{num(m.diagnosis_runs_month)}</dd></div>
            <div><dt className="text-graphite-500">Transcrições</dt><dd className="mt-1 tabular-nums text-lg">{num(m.transcriptions_month)} <span className="text-xs text-graphite-500">({num(Math.round(m.audio_seconds_month / 60))} min)</span></dd></div>
            <div><dt className="text-graphite-500">Relatórios PDF</dt><dd className="mt-1 tabular-nums text-lg">{num(m.reports_month)}</dd></div>
            <div><dt className="text-graphite-500">Tokens de entrada</dt><dd className="mt-1 tabular-nums text-lg">{num(m.input_tokens_month)}</dd></div>
            <div><dt className="text-graphite-500">Tokens de saída</dt><dd className="mt-1 tabular-nums text-lg">{num(m.output_tokens_month)}</dd></div>
          </dl>
          <p className="mt-5 rounded-lg bg-mist p-3 text-sm">
            Custo estimado: <strong>{money(aiCost)}</strong>
            <span className="block text-xs text-graphite-500">
              Estimativa com US$ {p.inputPerMTok}/{p.outputPerMTok} por milhão de tokens e US$ {p.transcribePerMinute}/min de áudio. Confira o valor real em platform.openai.com &gt; Usage.
            </span>
          </p>
        </div>

        {costs && <AiCostsCard c={costs} />}

        <div className="rounded-xl border border-mist-200 bg-white p-6">
          <h2 className="font-semibold">Operação</h2>
          <ul className="mt-4 divide-y divide-mist-200 text-sm">
            <li className="flex justify-between py-2.5"><span>Fotos guardadas</span><span className="tabular-nums">{num(m.photos_stored)}</span></li>
            <li className="flex justify-between py-2.5"><span>Gravações guardadas</span><span className="tabular-nums">{num(m.recordings_stored)}</span></li>
            <li className="flex justify-between py-2.5">
              <Link href="/admin/suporte" className="text-brand hover:text-brand-dark">Chamados de suporte abertos</Link>
              <span className="tabular-nums">{num(m.tickets_open)}</span>
            </li>
            <li className="flex justify-between py-2.5">
              <Link href="/admin/registros" className="text-brand hover:text-brand-dark">Erros nas últimas 24 h</Link>
              <span className={m.errors_24h ? "tabular-nums text-red-700" : "tabular-nums"}>{num(m.errors_24h)}</span>
            </li>
          </ul>
        </div>
      </section>

      <section>
        <h2 className="mb-3 font-semibold">Faturamento dos últimos 12 meses</h2>
        <Table head={["Mês", "Moeda", "Total confirmado"]} empty={m.revenue_12m.length ? undefined : "Nenhum pagamento confirmado ainda."}>
          {m.revenue_12m.map((r) => (
            <tr key={`${r.month}-${r.currency}`}>
              <td className="px-4 py-3 tabular-nums">{r.month}</td>
              <td className="px-4 py-3">{r.currency}</td>
              <td className="px-4 py-3 tabular-nums">{money(Number(r.total), r.currency)}</td>
            </tr>
          ))}
        </Table>
      </section>
    </AdminPage>
  );
}

type AiCosts = {
  days: number;
  price_in_per_m: number;
  price_out_per_m: number;
  estimate_per_diagnosis: number;
  replies: number;
  counted: number;
  followups: number;
  conversations: number;
  measured_calls: number;
  input_tokens: number;
  output_tokens: number;
  cost_usd: number;
  cost_per_conversation: number | null;
  by_plan: { plan_id: string; users: number; conversations: number; cost_usd: number }[];
  top_users: { user_id: string; name: string | null; plan_id: string | null; counted: number; conversations: number; input_tokens: number; output_tokens: number; cost_usd: number }[];
};

/** Custo real medido (tokens registrados) × estimativa conservadora usada nos planos. */
function AiCostsCard({ c }: { c: AiCosts }) {
  const usd = (v: number | null | undefined, d = 4) => (v == null ? "—" : `US$ ${Number(v).toFixed(d)}`);
  const n = (v: number) => new Intl.NumberFormat("pt-BR").format(v);
  return (
    <div className="rounded-xl border border-mist-200 bg-white p-6 lg:col-span-2" data-testid="ai-costs">
      <h2 className="font-semibold">Custo da IA por diagnóstico (últimos {c.days} dias)</h2>
      <dl className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
        <div><dt className="text-graphite-500">Conversas</dt><dd className="mt-1 tabular-nums text-lg">{n(c.conversations)}</dd></div>
        <div><dt className="text-graphite-500">Diagnósticos contados</dt><dd className="mt-1 tabular-nums text-lg">{n(c.counted)}</dd></div>
        <div><dt className="text-graphite-500">Respostas de acompanhamento (grátis)</dt><dd className="mt-1 tabular-nums text-lg">{n(c.followups)}</dd></div>
        <div><dt className="text-graphite-500">Custo total medido</dt><dd className="mt-1 tabular-nums text-lg">{usd(c.cost_usd, 2)}</dd></div>
      </dl>
      <p className="mt-4 rounded-lg bg-mist p-3 text-sm" data-testid="ai-cost-per-diag">
        <strong>Medido:</strong> {usd(c.cost_per_conversation)} por conversa ({n(c.input_tokens)} tokens de entrada e {n(c.output_tokens)} de saída, {n(c.measured_calls)} chamadas com tokens registrados).
        <span className="mt-1 block"><strong>Estimativa usada nos planos:</strong> {usd(c.estimate_per_diagnosis, 2)} por diagnóstico, até haver uma amostra maior.</span>
        <span className="mt-1 block text-xs text-graphite-500">Preços: US$ {c.price_in_per_m} (entrada) e US$ {c.price_out_per_m} (saída) por milhão de tokens. Inclui respostas de acompanhamento, fotos e fichas de diagnóstico.</span>
      </p>
      {c.by_plan.length > 0 && (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[420px] text-sm">
            <thead><tr className="border-b border-mist-200 text-left text-xs text-graphite-500"><th className="py-2">Plano</th><th>Clientes</th><th>Conversas</th><th className="text-right">Custo</th></tr></thead>
            <tbody>{c.by_plan.map((r) => <tr key={r.plan_id} className="border-b border-mist-200 last:border-0"><td className="py-2 uppercase">{r.plan_id}</td><td>{n(r.users)}</td><td>{n(r.conversations)}</td><td className="text-right tabular-nums">{usd(r.cost_usd)}</td></tr>)}</tbody>
          </table>
        </div>
      )}
      {c.top_users.length > 0 && (
        <div className="mt-4 overflow-x-auto">
          <p className="mb-2 text-xs font-medium text-graphite-500">Clientes com maior custo</p>
          <table className="w-full min-w-[520px] text-sm">
            <thead><tr className="border-b border-mist-200 text-left text-xs text-graphite-500"><th className="py-2">Cliente</th><th>Plano</th><th>Diagnósticos</th><th>Conversas</th><th className="text-right">Custo</th></tr></thead>
            <tbody>{c.top_users.map((r) => <tr key={r.user_id} className="border-b border-mist-200 last:border-0"><td className="py-2"><Link href={`/admin/usuarios/${r.user_id}`} className="text-brand hover:text-brand-dark">{r.name || r.user_id.slice(0, 8)}</Link></td><td className="uppercase">{r.plan_id ?? "—"}</td><td>{n(r.counted)}</td><td>{n(r.conversations)}</td><td className="text-right tabular-nums">{usd(r.cost_usd)}</td></tr>)}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}
