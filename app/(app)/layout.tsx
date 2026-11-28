import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/app/app-shell";
import { fmt } from "@/lib/i18n/format";
import { getDictionary } from "@/lib/i18n/server";
import { createClient, getProfile, requireUser } from "@/lib/supabase/server";
import { getMyWorkshop } from "@/lib/workshop";
import { BillingBanner } from "@/components/app/billing-banner";

export const metadata: Metadata = { robots: { index: false } };

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const supabase = await createClient();
  const [profile, { t, locale }, mine, { data: isAdmin }] = await Promise.all([getProfile(), getDictionary(), getMyWorkshop(), supabase.rpc("is_admin")]);
  // Área da oficina: contas Oficina e quem faz parte da equipe de uma oficina (ex.: mecânico convidado)
  const showWorkshop = Boolean(mine?.workshop) || profile?.account_type === "workshop";

  // Aviso de renovação a pagar ou de atraso (o cliente não recebe e-mail de cobrança)
  let banner: { kind: "past_due" | "renewal"; plan: string; date: string } | null = null;
  const { data: sub } = await supabase
    .from("subscriptions")
    .select("id, status, current_period_end, plans(name)")
    .eq("user_id", user.id)
    .in("status", ["active", "past_due"])
    .maybeSingle();
  if (sub?.current_period_end) {
    const planName = (sub.plans as unknown as { name: string } | null)?.name ?? "";
    const day = (d: Date) => new Intl.DateTimeFormat(locale === "pt" ? "pt-BR" : "es-PY", { dateStyle: "long", timeZone: "America/Asuncion" }).format(d);
    if (sub.status === "past_due") {
      const { data: settings } = await supabase.from("billing_settings").select("grace_days").eq("id", 1).maybeSingle();
      const until = new Date(new Date(sub.current_period_end).getTime() + (settings?.grace_days ?? 7) * 86400000);
      banner = { kind: "past_due", plan: planName, date: day(until) };
    } else {
      const { data: renewal } = await supabase.from("payments").select("due_at").eq("subscription_id", sub.id).eq("kind", "renewal").eq("status", "pending").limit(1).maybeSingle();
      if (renewal) banner = { kind: "renewal", plan: planName, date: day(new Date(renewal.due_at ?? sub.current_period_end)) };
    }
  }
  return (
    <AppShell t={t.app.nav} userName={profile?.full_name ?? ""} userEmail={user.email ?? ""} showWorkshop={showWorkshop} showAdmin={isAdmin === true} heavy={profile?.segment === "heavy"}>
      {banner && !profile?.suspended && <BillingBanner t={t.app.billing} {...banner} />}
      {profile?.suspended ? (
        <div className="mx-auto max-w-lg px-4 py-16">
          <div className="rounded-xl border border-red-200 bg-white p-8">
            <h1 className="h-display text-2xl">{t.app.suspended.title}</h1>
            <p className="mt-3 text-graphite-600">{t.app.suspended.text}</p>
            {profile.suspended_reason && <p className="mt-2 text-sm text-graphite-600">{fmt(t.app.suspended.reason, { reason: profile.suspended_reason })}</p>}
            <Link href="/contato" className="mt-6 inline-block font-medium text-brand hover:text-brand-dark">{t.app.suspended.contact}</Link>
          </div>
        </div>
      ) : (
        children
      )}
    </AppShell>
  );
}
