import { AdminPage } from "@/components/admin/ui";
import { AdminForm, RunAction } from "@/components/admin/forms";
import { Field, Input } from "@/components/ui/field";
import { runBilling, updateBillingSettings } from "@/app/actions/admin";
import { dateTime, requireAdmin } from "@/lib/admin";

export const metadata = { title: "Configurações" };

export default async function SettingsPage() {
  const { supabase } = await requireAdmin();
  const { data } = await supabase.from("billing_settings").select("*").eq("id", 1).maybeSingle();
  const s = (data ?? { payment_instructions: "", grace_days: 7, renewal_notice_days: 5, updated_at: null }) as { payment_instructions: string; grace_days: number; renewal_notice_days: number; updated_at: string | null };
  const env = {
    openai: Boolean(process.env.OPENAI_API_KEY),
    cron: Boolean(process.env.CRON_SECRET),
    secret: Boolean(process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY),
    appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "",
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "",
    email: process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? "",
    whatsapp: process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP ?? "",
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
          </AdminForm>
          <p className="mt-3 text-xs text-graphite-500">Última alteração: {dateTime(s.updated_at)}</p>
        </div>

        <div className="space-y-5">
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
