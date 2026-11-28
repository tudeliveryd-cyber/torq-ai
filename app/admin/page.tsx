import Link from "@/components/app/app-link";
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
  const plans = ["plus", "pro", "business", "heavy"];

  return (
    <AdminPage title="Visão geral" subtitle="Números reais do banco de dados. Conteúdo de conversas não é exibido aqui.">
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
        <Stat label="Assinaturas ativas" value={num(m.subscriptions_active)} tone="brand" hint={plans.map((id) => `${id === "plus" ? "START" : id.toUpperCase()}: ${m.subscriptions_by_plan[id] ?? 0}`).join(" · ")} />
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

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-mist-200 bg-white p-6">
          <h2 className="font-semibold">Consumo da inteligência artificial (mês)</h2>
          <dl className="mt-4 grid grid-cols-2 gap-4 text-sm">
            <div><dt className="text-graphite-500">Respostas do assistente</dt><dd className="mt-1 font-mono text-lg">{num(m.replies_month)}</dd></div>
            <div><dt className="text-graphite-500">Fichas de diagnóstico</dt><dd className="mt-1 font-mono text-lg">{num(m.diagnosis_runs_month)}</dd></div>
            <div><dt className="text-graphite-500">Transcrições</dt><dd className="mt-1 font-mono text-lg">{num(m.transcriptions_month)} <span className="text-xs text-graphite-500">({num(Math.round(m.audio_seconds_month / 60))} min)</span></dd></div>
            <div><dt className="text-graphite-500">Relatórios PDF</dt><dd className="mt-1 font-mono text-lg">{num(m.reports_month)}</dd></div>
            <div><dt className="text-graphite-500">Tokens de entrada</dt><dd className="mt-1 font-mono text-lg">{num(m.input_tokens_month)}</dd></div>
            <div><dt className="text-graphite-500">Tokens de saída</dt><dd className="mt-1 font-mono text-lg">{num(m.output_tokens_month)}</dd></div>
          </dl>
          <p className="mt-5 rounded-lg bg-mist p-3 text-sm">
            Custo estimado: <strong>{money(aiCost)}</strong>
            <span className="block text-xs text-graphite-500">
              Estimativa com US$ {p.inputPerMTok}/{p.outputPerMTok} por milhão de tokens e US$ {p.transcribePerMinute}/min de áudio. Confira o valor real em platform.openai.com &gt; Usage.
            </span>
          </p>
        </div>

        <div className="rounded-xl border border-mist-200 bg-white p-6">
          <h2 className="font-semibold">Operação</h2>
          <ul className="mt-4 divide-y divide-mist-200 text-sm">
            <li className="flex justify-between py-2.5"><span>Fotos guardadas</span><span className="font-mono">{num(m.photos_stored)}</span></li>
            <li className="flex justify-between py-2.5"><span>Gravações guardadas</span><span className="font-mono">{num(m.recordings_stored)}</span></li>
            <li className="flex justify-between py-2.5">
              <Link href="/admin/suporte" className="text-brand hover:text-brand-dark">Chamados de suporte abertos</Link>
              <span className="font-mono">{num(m.tickets_open)}</span>
            </li>
            <li className="flex justify-between py-2.5">
              <Link href="/admin/registros" className="text-brand hover:text-brand-dark">Erros nas últimas 24 h</Link>
              <span className={m.errors_24h ? "font-mono text-red-700" : "font-mono"}>{num(m.errors_24h)}</span>
            </li>
          </ul>
        </div>
      </section>

      <section>
        <h2 className="mb-3 font-semibold">Faturamento dos últimos 12 meses</h2>
        <Table head={["Mês", "Moeda", "Total confirmado"]} empty={m.revenue_12m.length ? undefined : "Nenhum pagamento confirmado ainda."}>
          {m.revenue_12m.map((r) => (
            <tr key={`${r.month}-${r.currency}`}>
              <td className="px-4 py-3 font-mono">{r.month}</td>
              <td className="px-4 py-3">{r.currency}</td>
              <td className="px-4 py-3 font-mono">{money(Number(r.total), r.currency)}</td>
            </tr>
          ))}
        </Table>
      </section>
    </AdminPage>
  );
}
