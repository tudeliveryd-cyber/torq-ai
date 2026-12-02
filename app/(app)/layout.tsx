import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "@/components/app/app-link";
import { AppShell } from "@/components/app/app-shell";
import { fmt } from "@/lib/i18n/format";
import { getDictionary } from "@/lib/i18n/server";
import { createClient, getProfile, requireUser } from "@/lib/supabase/server";
import { getMyWorkshop } from "@/lib/workshop";
import { BillingBanner } from "@/components/app/billing-banner";
import { LogoBadge } from "@/components/brand/logo";

export const metadata: Metadata = { robots: { index: false } };

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  // Acesso só do Comercial (ex.: o sócio): não usa o aplicativo das oficinas
  if (user.user_metadata?.sales_only === true) redirect("/comercial/funil");
  const supabase = await createClient();

  // Assinatura: situação conferida a cada tela. Se o período pago terminou (ou está perto de terminar
  // sem cobrança gerada), atualiza agora, sem esperar a rotina diária. O plano do cadastro é lido depois.
  const loadSub = () =>
    supabase
      .from("subscriptions")
      .select("id, status, current_period_end, cancel_at_period_end, plans(name)")
      .eq("user_id", user.id)
      .in("status", ["active", "past_due"])
      .order("current_period_end", { ascending: false })
      .limit(1)
      .maybeSingle();
  let { data: sub } = await loadSub();
  const { data: settings } = sub ? await supabase.from("billing_settings").select("grace_days, renewal_notice_days").eq("id", 1).maybeSingle() : { data: null };
  const graceMs = Number(settings?.grace_days ?? 7) * 86400000;
  const noticeMs = Number(settings?.renewal_notice_days ?? 5) * 86400000;
  let renewalDue: string | null = null;
  if (sub?.current_period_end) {
    const end = new Date(sub.current_period_end).getTime();
    const { data: renewal } = await supabase.from("payments").select("due_at").eq("subscription_id", sub.id).eq("kind", "renewal").eq("status", "pending").limit(1).maybeSingle();
    renewalDue = renewal ? (renewal.due_at ?? sub.current_period_end) : null;
    const now = Date.now();
    const needsRefresh =
      (sub.status === "active" && end <= now) ||
      (sub.status === "past_due" && end + graceMs <= now) ||
      (sub.status === "active" && !sub.cancel_at_period_end && !renewal && end - noticeMs <= now);
    if (needsRefresh) {
      // A função existe a partir da migração 12; antes disso a chamada falha e nada muda aqui.
      const { error } = await supabase.rpc("billing_refresh_me");
      if (!error) {
        ({ data: sub } = await loadSub());
        if (sub) {
          const { data: again } = await supabase.from("payments").select("due_at").eq("subscription_id", sub.id).eq("kind", "renewal").eq("status", "pending").limit(1).maybeSingle();
          renewalDue = again ? (again.due_at ?? sub.current_period_end) : null;
        }
      }
    }
  }

  const [profile, { t, locale }, mine, { data: isAdmin }] = await Promise.all([getProfile(), getDictionary(), getMyWorkshop(), supabase.rpc("is_admin")]);
  // Área da oficina: contas Oficina e quem faz parte da equipe de uma oficina (ex.: mecânico convidado)
  const showWorkshop = Boolean(mine?.workshop) || profile?.account_type === "workshop";

  // Aviso de renovação a pagar ou de atraso (o cliente não recebe e-mail de cobrança)
  let banner: { kind: "past_due" | "renewal"; plan: string; date: string } | null = null;
  if (sub?.current_period_end) {
    const planName = (sub.plans as unknown as { name: string } | null)?.name ?? "";
    const day = (d: Date) => new Intl.DateTimeFormat(locale === "pt" ? "pt-BR" : "es-PY", { dateStyle: "long", timeZone: "America/Asuncion" }).format(d);
    if (sub.status === "past_due") {
      banner = { kind: "past_due", plan: planName, date: day(new Date(new Date(sub.current_period_end).getTime() + graceMs)) };
    } else if (renewalDue) {
      banner = { kind: "renewal", plan: planName, date: day(new Date(renewalDue)) };
    }
  }
  return (
    <AppShell t={t.app.nav} userName={profile?.full_name ?? ""} userEmail={user.email ?? ""} showWorkshop={showWorkshop} showAdmin={isAdmin === true} heavy={profile?.segment === "heavy"}>
      {banner && !profile?.suspended && <BillingBanner t={t.app.billing} {...banner} />}
      {profile?.suspended ? (
        <div className="mx-auto max-w-lg px-4 py-16">
          <div className="rounded-xl border border-red-200 bg-white p-8 text-center" data-testid="account-suspended">
            <LogoBadge tone="light" className="mx-auto mb-6 max-w-[180px]" />
            <h1 className="h-display text-2xl">{t.app.suspended.title}</h1>
            <p className="mt-3 text-graphite-600">{t.app.suspended.text}</p>
            {profile.suspended_reason && <p className="mt-2 text-sm text-graphite-600">{fmt(t.app.suspended.reason, { reason: profile.suspended_reason })}</p>}
            <Link href={t.auth.paths.contact} className="mt-6 inline-block font-medium text-brand hover:text-brand-dark">{t.app.suspended.contact}</Link>
          </div>
        </div>
      ) : (
        children
      )}
    </AppShell>
  );
}
