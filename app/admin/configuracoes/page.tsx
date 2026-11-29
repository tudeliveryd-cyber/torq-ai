import { AdminPage } from "@/components/admin/ui";
import { AdminForm, RunAction } from "@/components/admin/forms";
import { Field, Input } from "@/components/ui/field";
import { runBilling, updateBillingSettings, updatePygRate } from "@/app/actions/admin";
import { formatPyg } from "@/lib/config/plans";
import { getPygRate } from "@/lib/currency";
import { dateTime, requireAdmin } from "@/lib/admin";
import { supportWhatsapp } from "@/lib/support";

export const metadata = { title: "Configurações" };

export default async function SettingsPage() {
  const { supabase } = await requireAdmin();
  const [{ data }, pyg] = await Promise.all([supabase.from("billing_settings").select("*").eq("id", 1).maybeSingle(), getPygRate()]);
  const s = (data ?? { payment_instructions: "", grace_days: 7, renewal_notice_days: 5, updated_at: null }) as { payment_instructions: string; grace_days: number; renewal_notice_days: number; updated_at: string | null };
  // Regras do acompanhamento e preços da IA (migração 17); sem as colunas, os campos não aparecem
  const extra = (data ?? {}) as { followup_free_replies?: number; followup_window_hours?: number; ai_input_usd_per_m?: number; ai_output_usd_per_m?: number; ai_estimate_usd_per_diagnosis?: number };
  const env = {
    openai: Boolean(process.env.OPENAI_API_KEY),
    cron: Boolean(process.env.CRON_SECRET),
    secret: Boolean(process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY),
    appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "",
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "",
    email: process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? "",
    whatsapp: supportWhatsapp(),
  };
  const row = (label: string, ok: boolean, value?: string) => (
    <li className="flex items-center justify-between py-2.5">
      <span>{label}</span>
      <span className={ok ? "text-emerald-700" : "text-red-700"}>{ok ? value || "configurado" : "não configurado"}</span>
    </li>
  );

  return (
    <AdminPage title="Configurações">
      <section className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-mist-200 bg-white p-6">
          <h2 className="font-semibold">Cobrança</h2>
          <p className="mt-1 text-sm text-graphite-600">Enquanto o pagamento online não estiver integrado, os clientes pagam conforme estas instruções e você confirma o pagamento no cadastro do cliente.</p>
          <AdminForm action={updateBillingSettings} submitLabel="Salvar" className="mt-4 space-y-4">
            <Field label="Instruções de pagamento (exibidas ao cliente)" hint="Ex.: dados bancários, alias, QR, Pix e como enviar o comprovante.">
              <textarea name="payment_instructions" defaultValue={s.payment_instructions} rows={7} maxLength={3000} className="w-full rounded-lg border border-mist-200 px-3 py-2.5 text-[15px] outline-none focus:border-brand" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Carência após o vencimento (dias)"><Input name="grace_days" type="number" min={0} max={60} defaultValue={s.grace_days} /></Field>
              <Field label="Gerar renovação antes (dias)"><Input name="renewal_notice_days" type="number" min={1} max={30} defaultValue={s.renewal_notice_days} /></Field>
            </div>
            {extra.followup_free_replies !== undefined && (
              <fieldset className="space-y-3 rounded-lg border border-mist-200 p-4" data-testid="followup-settings">
                <legend className="px-1 text-sm font-medium">Diagnósticos e custo da IA (planos novos)</legend>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Respostas de acompanhamento grátis"><Input name="followup_free_replies" type="number" min={0} max={200} defaultValue={extra.followup_free_replies} /></Field>
                  <Field label="Janela do acompanhamento (horas)"><Input name="followup_window_hours" type="number" min={1} max={720} defaultValue={extra.followup_window_hours} /></Field>
                  <Field label="OpenAI: US$ por milhão (entrada)"><Input name="ai_input_usd_per_m" type="number" step="0.0001" min={0} defaultValue={extra.ai_input_usd_per_m} /></Field>
                  <Field label="OpenAI: US$ por milhão (saída)"><Input name="ai_output_usd_per_m" type="number" step="0.0001" min={0} defaultValue={extra.ai_output_usd_per_m} /></Field>
                  <Field label="Estimativa por diagnóstico (US$)"><Input name="ai_estimate_usd_per_diagnosis" type="number" step="0.0001" min={0} defaultValue={extra.ai_estimate_usd_per_diagnosis} /></Field>
                </div>
              </fieldset>
            )}
          </AdminForm>
          <p className="mt-3 text-xs text-graphite-500">Última alteração: {dateTime(s.updated_at)}</p>
        </div>

        <div className="space-y-5">
          <div className="rounded-xl border border-mist-200 bg-white p-6" data-testid="pyg-settings">
            <h2 className="font-semibold">Cotação do dólar em Guaranis</h2>
            <p className="mt-1 text-sm text-graphite-600">Usada só para mostrar os preços em Gs. (arredondados para o milhar) no site, na assinatura e no painel. Os preços dos planos continuam em US$ e as cobranças já feitas mantêm os valores originais.</p>
            <AdminForm action={updatePygRate} submitLabel="Salvar cotação" className="mt-4 space-y-4">
              <Field label="Guaranis por US$ 1" hint="Ex.: 7300">
                <Input name="pyg_per_usd" inputMode="decimal" defaultValue={pyg ? String(pyg.rate) : ""} placeholder="7300" />
              </Field>
            </AdminForm>
            <p className="mt-3 text-xs text-graphite-500">
              {pyg ? <>Cotação atual: Gs. {new Intl.NumberFormat("es-PY").format(pyg.rate)} · atualizada em {dateTime(pyg.updatedAt)} · exemplo: US$ 39,90 = {formatPyg(39.9, pyg.rate)}</> : "Sem cotação: os preços aparecem só em US$."}
            </p>
          </div>
          <div className="rounded-xl border border-mist-200 bg-white p-6">
            <h2 className="font-semibold">Rotina de cobrança</h2>
            <p className="mt-1 text-sm text-graphite-600">Roda automaticamente uma vez por dia. Use o botão para rodar agora (gera renovações, marca atrasos e bloqueia vencidas após a carência).</p>
            <div className="mt-4"><RunAction label="Executar rotina agora" action={runBilling} /></div>
          </div>
          <div className="rounded-xl border border-mist-200 bg-white p-6">
            <h2 className="font-semibold">Ambiente</h2>
            <ul className="mt-3 divide-y divide-mist-200 text-sm">
              {row("Chave da OpenAI", env.openai)}
              {row("Rotina diária (CRON_SECRET)", env.cron)}
              {row("Chave secreta do Supabase (limpeza)", env.secret)}
              {row("Endereço do site", Boolean(env.siteUrl), env.siteUrl)}
              {row("Endereço do sistema", Boolean(env.appUrl), env.appUrl)}
              {row("E-mail de suporte", Boolean(env.email), env.email)}
              {row("WhatsApp de suporte", Boolean(env.whatsapp), env.whatsapp)}
            </ul>
            <p className="mt-3 text-xs text-graphite-500">Os valores secretos nunca são exibidos, apenas se estão configurados.</p>
          </div>
        </div>
      </section>
    </AdminPage>
  );
}
