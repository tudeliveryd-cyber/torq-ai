import type { Metadata } from "next";
import { displayLogin } from "@/lib/login-id";
import Link from "@/components/app/app-link";
import clsx from "clsx";
import { MessageCircle } from "lucide-react";
import { PageHeader } from "@/components/app/app-shell";
import { BackLink } from "@/components/app/back-link";
import { Pricing } from "@/components/site/pricing";
import { BillingActions, ExtraForm, RequestForm } from "@/components/app/billing-actions";
import { getDictionary } from "@/lib/i18n/server";
import { fmt } from "@/lib/i18n/format";
import { formatDate } from "@/lib/format";
import { formatPrice, formatUsd, planAllows, priceFor, type BillingInterval } from "@/lib/config/plans";
import { getPygRate } from "@/lib/currency";
import { getPublicPlans } from "@/lib/plans";
import { createClient, getProfile, requireUser } from "@/lib/supabase/server";
import { getUsage } from "@/lib/usage";
import { supportWhatsapp } from "@/lib/support";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDictionary();
  return { title: t.app.billing.title };
}

interface Sub {
  id: string;
  plan_id: string;
  billing_interval: BillingInterval;
  status: "pending" | "active" | "past_due" | "canceled" | "expired";
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  provider?: string;
}
interface Pay {
  id: string;
  subscription_id: string | null;
  amount: number;
  currency: string;
  status: "pending" | "paid" | "failed" | "refunded" | "canceled";
  kind: "subscription" | "renewal" | "courtesy" | "extra";
  pack_id?: string | null;
  method: string | null;
  reference: string | null;
  period_start: string | null;
  period_end: string | null;
  due_at: string | null;
  paid_at: string | null;
  created_at: string;
}

const statusTone: Record<string, string> = {
  active: "bg-emerald-50 text-emerald-800 border-emerald-200",
  pending: "bg-amber-50 text-amber-900 border-amber-200",
  past_due: "bg-red-50 text-red-800 border-red-200",
  canceled: "bg-mist text-graphite-600 border-mist-200",
  expired: "bg-mist text-graphite-600 border-mist-200",
  paid: "bg-emerald-50 text-emerald-800 border-emerald-200",
  failed: "bg-red-50 text-red-800 border-red-200",
  refunded: "bg-mist text-graphite-600 border-mist-200",
};

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ plano?: string; periodo?: string }> }) {
  const user = await requireUser("/conta/assinatura");
  // WhatsApp que recebe os comprovantes (só números, com código do país)
  const whatsapp = supportWhatsapp();
  const supabase = await createClient();
  const [{ t, locale }, profile, plans, sp, { data: subs }, { data: pays }, { data: settings }, pyg, usage, { data: packRows }] = await Promise.all([
    getDictionary(),
    getProfile(),
    getPublicPlans(),
    searchParams,
    supabase.from("subscriptions").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(20),
    supabase.from("payments").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(50),
    supabase.from("billing_settings").select("payment_instructions, grace_days").eq("id", 1).maybeSingle(),
    getPygRate(),
    getUsage(supabase, user.id),
    // Pacotes extras (migração 20); sem a tabela, a seção não aparece
    supabase.from("quota_packs").select("id, name, diagnoses, price_usd").eq("active", true).order("sort_order"),
  ]);
  const packs = ((packRows ?? []) as { id: string; name: string; diagnoses: number; price_usd: number }[]).map((p) => ({ ...p, price_usd: Number(p.price_usd) }));
  const rate = pyg?.rate ?? null;
  // Cobranças em US$ aparecem também em Guaranis (pela cotação atual); as em Gs. ficam como estão.
  const priceOf = (amount: number, currency = "USD") => (currency === "USD" ? formatPrice(amount, locale, rate) : `${currency} ${formatUsd(amount, locale)}`);
  const b = t.app.billing;
  const subscriptions = (subs ?? []) as Sub[];
  const payments = ((pays ?? []) as Pay[]).map((p) => ({ ...p, amount: Number(p.amount) }));
  const current = subscriptions.find((s) => s.status === "active" || s.status === "past_due");
  const pending = subscriptions.find((s) => s.status === "pending");
  const pendingPayment = payments.find((p) => p.status === "pending" && p.kind !== "extra");
  const pendingExtra = payments.find((p) => p.status === "pending" && p.kind === "extra");
  const packName = (id?: string | null) => packs.find((p) => p.id === id)?.name ?? b.kinds.extra;
  const planName = (id: string) => plans.find((p) => p.id === id)?.name ?? id;
  const currentPlan = plans.find((p) => p.id === (profile?.plan_id ?? "free"));
  const date = (d: string | null) => (d ? formatDate(d, locale, "UTC") : "—");
  const graceDays = (settings as { grace_days?: number } | null)?.grace_days ?? 7;
  const instructions = (settings as { payment_instructions?: string } | null)?.payment_instructions?.trim();

  // Pedido vindo da página de planos (/conta/assinatura?plano=plus&periodo=anual)
  const accountType = profile?.account_type ?? "mechanic";
  // Só aceita o pedido de um plano disponível para o tipo de conta (o banco também confere)
  const segment = profile?.segment ?? "light";
  // Planos da vitrine (ou o plano atual, para renovar); o segmento só vale para os planos antigos
  const wanted = plans.find(
    (p) =>
      p.id === sp.plano &&
      p.price_monthly_usd > 0 &&
      planAllows(p, accountType) &&
      (p.public_listed !== false || p.id === profile?.plan_id) &&
      (p.specialties?.length || (p.segment ?? "light") === segment),
  );
  const wantedInterval: BillingInterval = sp.periodo === "anual" ? "year" : sp.periodo === "semestral" ? "semester" : "month";
  const showRequest = wanted && !(pending && pending.plan_id === wanted.id && pending.billing_interval === wantedInterval);

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-8 sm:py-10">
      <BackLink href="/conta" label={t.app.account.title} />
      <PageHeader title={b.title} subtitle={b.subtitle} />

      {/* Plano atual */}
      <section className="rounded-xl border border-mist-200 bg-white p-6 sm:p-8">
        <p className="text-[12.5px] font-medium text-graphite-500">{b.currentPlan}</p>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h2 className="font-display text-2xl font-bold tracking-wide">{currentPlan?.name ?? b.noPlan}</h2>
          {current && <span className={clsx("rounded-full border px-2.5 py-0.5 text-xs font-medium", statusTone[current.status])}>{b.status[current.status]}</span>}
        </div>
        {current ? (
          <div className="mt-3 space-y-1 text-sm text-graphite-600">
            <p>
              {current.provider === "courtesy" && current.cancel_at_period_end
                ? fmt(b.trialUntil, { date: date(current.current_period_end) })
                : <>
                    {current.cancel_at_period_end
                      ? fmt(b.cancelScheduled, { date: date(current.current_period_end) })
                      : fmt(b.renewsOn, { date: date(current.current_period_end) })}{" "}
                    · {b.intervals[current.billing_interval]}
                  </>}
            </p>
            {current.status === "past_due" && current.current_period_end && (
              <p className="font-medium text-red-700">
                {fmt(b.graceUntil, { date: date(new Date(new Date(current.current_period_end).getTime() + graceDays * 86400000).toISOString()) })}
              </p>
            )}
          </div>
        ) : (
          <p className="mt-3 text-sm text-graphite-600">{b.freeInfo}</p>
        )}
        {current && !(current.provider === "courtesy" && current.cancel_at_period_end) && (
          <div className="mt-5">
            <BillingActions t={b} common={t.app.common} mode={current.cancel_at_period_end ? "resume" : "cancel"} />
          </div>
        )}
      </section>

      {/* Confirmação de novo pedido */}
      {showRequest && wanted && (
        <section className="rounded-xl border border-brand bg-brand-soft/40 p-6 sm:p-8">
          <h2 className="font-semibold">{b.requestTitle}</h2>
          <p className="mt-2 text-sm text-graphite-600">
            {fmt(b.requestText, {
              plan: wanted.name,
              interval: b.intervals[wantedInterval],
              amount: priceOf(priceFor(wanted, wantedInterval) ?? wanted.price_monthly_usd),
            })}
          </p>
          <RequestForm t={b} plan={wanted.id} interval={wantedInterval} />
        </section>
      )}

      {/* Pedido pendente e instruções de pagamento */}
      {pending && pendingPayment && (
        <section className="rounded-xl border border-amber-200 bg-white p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-semibold">{b.pendingTitle}</h2>
            <span className={clsx("rounded-full border px-2.5 py-0.5 text-xs font-medium", statusTone.pending)}>{b.status.pending}</span>
          </div>
          <p className="mt-2 text-sm text-graphite-600">
            {fmt(b.pendingText, {
              plan: planName(pending.plan_id),
              interval: b.intervals[pending.billing_interval],
              amount: priceOf(pendingPayment.amount, pendingPayment.currency),
              date: date(pendingPayment.due_at),
            })}
          </p>
          <div className="mt-5 rounded-lg border border-mist-200 bg-mist/60 p-4">
            <p className="mb-2 text-[12.5px] font-medium text-graphite-500">{b.howToPay}</p>
            <p className="whitespace-pre-wrap text-sm leading-relaxed">{instructions || b.noInstructions}</p>
          </div>
          <p className="mt-3 text-xs text-graphite-500">{b.activationNote}</p>
          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
            {whatsapp ? (
              <a
                href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(
                  fmt(b.proofMessage, {
                    plan: planName(pending.plan_id),
                    interval: b.intervals[pending.billing_interval],
                    amount: priceOf(pendingPayment.amount, pendingPayment.currency),
                    email: displayLogin(user.email),
                  }),
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-brand px-4 text-sm font-medium text-white hover:bg-brand-dark"
              >
                <MessageCircle className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                {b.sendProofWhatsapp}
              </a>
            ) : (
              <Link href={`${t.auth.paths.contact}?assunto=billing`} className="text-sm font-medium text-brand hover:text-brand-dark">
                {b.sendProof}
              </Link>
            )}
            <div className="sm:ml-auto">
              <BillingActions t={b} common={t.app.common} mode="cancelRequest" />
            </div>
          </div>
        </section>
      )}

      {/* Cobrança de renovação pendente (assinatura ativa) */}
      {current && !pending && pendingPayment && pendingPayment.subscription_id === current.id && (
        <section className="rounded-xl border border-amber-200 bg-white p-6 sm:p-8">
          <h2 className="font-semibold">{b.kinds.renewal}</h2>
          <p className="mt-2 text-sm text-graphite-600">
            {priceOf(pendingPayment.amount, pendingPayment.currency)} · {date(pendingPayment.due_at)}
          </p>
          <div className="mt-4 rounded-lg border border-mist-200 bg-mist/60 p-4">
            <p className="mb-2 text-[12.5px] font-medium text-graphite-500">{b.howToPay}</p>
            <p className="whitespace-pre-wrap text-sm leading-relaxed">{instructions || b.noInstructions}</p>
          </div>
        </section>
      )}

      {/* Diagnósticos extras (planos novos, por diagnóstico) */}
      {packs.length > 0 && usage?.plan.quota_unit === "diagnosis" && (usage.shared || current) && (
        <section id="extras" className="scroll-mt-24 rounded-xl border border-mist-200 bg-white p-6 sm:p-8" data-testid="extras">
          <h2 className="font-semibold">{b.extras.title}</h2>
          {usage.shared ? (
            <p className="mt-2 text-sm text-graphite-600">{b.extras.staffNote}</p>
          ) : (
            <>
              <p className="mt-2 text-sm text-graphite-600">{fmt(b.extras.text, { date: date(usage.resetsAt.toISOString()) })}</p>
              {usage.limit !== null && (
                <p className="mt-2 text-sm font-medium" data-testid="extras-usage">
                  {fmt(b.extras.usage, { used: usage.used, limit: usage.limit })}
                  {usage.extra ? <span className="block text-xs font-normal text-graphite-500">{fmt(b.extras.hasExtra, { n: usage.extra })}</span> : null}
                </p>
              )}
              {pendingExtra && (
                <div className="mt-5 rounded-lg border border-amber-200 bg-amber-50/50 p-4" data-testid="extra-pending">
                  <p className="font-medium">{b.extras.pendingTitle}</p>
                  <p className="mt-1 text-sm text-graphite-600">
                    {fmt(b.extras.pendingText, { name: packName(pendingExtra.pack_id), amount: priceOf(pendingExtra.amount, pendingExtra.currency), date: date(pendingExtra.due_at) })}
                  </p>
                  <p className="mb-1 mt-4 text-[12.5px] font-medium text-graphite-500">{b.howToPay}</p>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed">{instructions || b.noInstructions}</p>
                  {whatsapp && (
                    <a
                      href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(
                        fmt(b.extras.proofMessage, { name: packName(pendingExtra.pack_id), amount: priceOf(pendingExtra.amount, pendingExtra.currency), email: displayLogin(user.email) }),
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-4 inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-brand px-4 text-sm font-medium text-white hover:bg-brand-dark"
                    >
                      <MessageCircle className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      {b.sendProofWhatsapp}
                    </a>
                  )}
                </div>
              )}
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                {packs.map((p) => (
                  <div key={p.id} className="rounded-lg border border-mist-200 p-5" data-testid={`extra-pack-${p.id}`}>
                    <p className="font-display text-xl font-bold tracking-wide">{p.name}</p>
                    <p className="mt-1 text-lg font-semibold">{priceOf(p.price_usd)}</p>
                    <p className="text-xs text-graphite-500">{fmt(b.extras.perDiag, { v: `US$ ${formatUsd(p.price_usd / p.diagnoses, locale)}` })}</p>
                    <ExtraForm t={b} pack={p.id} label={b.extras.buy} />
                  </div>
                ))}
              </div>
              {pendingExtra && <p className="mt-3 text-xs text-graphite-500">{b.extras.replaceNote}</p>}
            </>
          )}
        </section>
      )}

      {/* Planos */}
      <section className="rounded-xl border border-mist-200 bg-mist/40 p-6 sm:p-8">
        <h2 className="mb-6 font-semibold">{b.changePlan}</h2>
        <Pricing t={t.pricing} plans={plans} locale={locale} basePath="/conta/assinatura" accountType={accountType} segment={segment} pyg={pyg} />
      </section>

      {/* Histórico */}
      <section className="overflow-hidden rounded-xl border border-mist-200 bg-white">
        <h2 className="border-b border-mist-200 px-6 py-4 font-semibold">{b.history}</h2>
        {payments.length === 0 ? (
          <p className="px-6 py-5 text-sm text-graphite-600">{b.noHistory}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-mist/60 text-left">
                <tr>
                  {[b.columns.date, b.columns.description, b.columns.amount, b.columns.status, b.columns.method].map((h) => (
                    <th key={h} className="eyebrow px-6 py-3 text-[11px] font-medium text-graphite-500">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-mist-200">
                {payments.map((p) => {
                  const sub = subscriptions.find((s) => s.id === p.subscription_id);
                  return (
                    <tr key={p.id}>
                      <td className="px-6 py-3 whitespace-nowrap">{date(p.paid_at ?? p.created_at)}</td>
                      <td className="px-6 py-3">
                        {b.kinds[p.kind]} {p.kind === "extra" ? `· ${packName(p.pack_id)}` : sub ? `· ${planName(sub.plan_id)} (${b.intervals[sub.billing_interval]})` : ""}
                        {p.period_start && p.period_end && <span className="block text-xs text-graphite-500">{date(p.period_start)} – {date(p.period_end)}</span>}
                      </td>
                      <td className="px-6 py-3 whitespace-nowrap tabular-nums">{p.currency} {formatUsd(p.amount, locale)}</td>
                      <td className="px-6 py-3">
                        <span className={clsx("rounded-full border px-2 py-0.5 text-xs", statusTone[p.status])}>{b.paymentStatus[p.status]}</span>
                      </td>
                      <td className="px-6 py-3 text-graphite-600">{p.method ? (b.methods[p.method] ?? p.method) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
