import type { Metadata } from "next";
import { BookOpen, ChevronRight, CreditCard, Download, FolderLock, KeyRound, LogOut, ShieldCheck } from "lucide-react";
import { DeleteAccount } from "@/components/app/delete-account";
import Link from "@/components/app/app-link";
import { PageHeader } from "@/components/app/app-shell";
import { AccountForm } from "@/components/app/account-form";
import { Button, ButtonLink } from "@/components/ui/button";
import { signOut } from "@/app/actions/auth";
import { getDictionary } from "@/lib/i18n/server";
import { fmt } from "@/lib/i18n/format";
import { createClient, getProfile, requireUser } from "@/lib/supabase/server";
import { getUsage } from "@/lib/usage";
import { SpecialtiesForm } from "@/components/app/specialties-form";
import { helpContent } from "@/lib/help";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDictionary();
  return { title: t.app.account.title };
}

export default async function AccountPage() {
  const user = await requireUser("/conta");
  const supabase = await createClient();
  const [{ t, locale }, profile, usage, { data: isAdmin }] = await Promise.all([getDictionary(), getProfile(), getUsage(supabase, user.id), supabase.rpc("is_admin")]);
  const a = t.app.account;
  const plan = usage?.plan;

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-8 sm:py-10">
      <PageHeader title={a.title} subtitle={a.subtitle} />

      {profile && (
        <section className="rounded-xl border border-mist-200 bg-white p-6 sm:p-8">
          <h2 className="mb-5 font-semibold">{a.profile}</h2>
          <AccountForm t={a} auth={t.auth} common={t.app.common} profile={profile} email={user.email ?? ""} />
        </section>
      )}

      {profile?.specialties && (
        <section id="especialidades" className="scroll-mt-20 rounded-xl border border-mist-200 bg-white p-6 sm:p-8">
          <h2 className="font-semibold">{a.specialties.title}</h2>
          <p className="mb-5 mt-1 text-sm text-graphite-600">{a.specialties.subtitle}</p>
          <SpecialtiesForm
            initial={profile.specialties}
            planHasHeavy={Boolean(plan?.allow_heavy)}
            t={{ names: t.auth.signup.specialtyNames, hints: t.auth.signup.specialtyHints, save: a.specialties.save, saved: a.specialties.saved, required: a.specialties.required, generic: a.specialties.generic, heavyNote: a.specialties.heavyNote }}
          />
        </section>
      )}

      {plan && (
        <section className="rounded-xl border border-mist-200 bg-white p-6 sm:p-8">
          <h2 className="font-semibold">{a.plan}</h2>
          <div className="mt-5 flex flex-col gap-4 rounded-lg border border-mist-200 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="eyebrow text-graphite-500">{a.currentPlan}</p>
              <p className="mt-1 text-lg font-semibold">{plan.name}</p>
            </div>
            <ul className="space-y-1 text-sm text-graphite-600 sm:text-right">
              <li>{plan.monthly_queries === null ? a.unlimitedQueries : fmt(a.queries, { n: plan.monthly_queries })}</li>
              <li>{plan.max_vehicles === null ? a.unlimitedVehicles : fmt(a.vehicles, { n: plan.max_vehicles })}</li>
            </ul>
          </div>
          <Link href="/conta/assinatura" className="mt-1 inline-flex min-h-[40px] items-center text-sm font-medium text-brand hover:text-brand-dark">{a.billing}</Link>
        </section>
      )}

      <Link href="/conta/assinatura" className="flex items-center gap-4 rounded-xl border border-mist-200 bg-white p-6 transition-colors hover:border-graphite-500 sm:p-8">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-mist-200">
          <CreditCard className="h-5 w-5 text-graphite-600" strokeWidth={1.5} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{a.billing}</span>
          <span className="mt-0.5 block text-sm text-graphite-600">{a.billingHint}</span>
        </span>
        <ChevronRight className="h-5 w-5 text-graphite-500" strokeWidth={1.75} aria-hidden="true" />
      </Link>

      <Link href="/ajuda" className="flex items-center gap-4 rounded-xl border border-mist-200 bg-white p-6 transition-colors hover:border-graphite-500 sm:p-8" data-testid="account-help">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-mist-200">
          <BookOpen className="h-5 w-5 text-graphite-600" strokeWidth={1.5} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{helpContent(locale).accountCard}</span>
          <span className="mt-0.5 block text-sm text-graphite-600">{helpContent(locale).accountCardHint}</span>
        </span>
        <ChevronRight className="h-5 w-5 text-graphite-500" strokeWidth={1.75} aria-hidden="true" />
      </Link>

      <Link href="/conta/arquivos" className="flex items-center gap-4 rounded-xl border border-mist-200 bg-white p-6 transition-colors hover:border-graphite-500 sm:p-8">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-mist-200">
          <FolderLock className="h-5 w-5 text-graphite-600" strokeWidth={1.5} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{a.files}</span>
          <span className="mt-0.5 block text-sm text-graphite-600">{a.filesHint}</span>
        </span>
        <ChevronRight className="h-5 w-5 text-graphite-500" strokeWidth={1.75} aria-hidden="true" />
      </Link>

      {isAdmin === true && (
        <Link href="/admin" className="flex items-center gap-4 rounded-xl border border-mist-200 bg-white p-6 transition-colors hover:border-graphite-500 sm:p-8">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-mist-200">
            <ShieldCheck className="h-5 w-5 text-graphite-600" strokeWidth={1.5} aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1 font-semibold">{a.admin}</span>
          <ChevronRight className="h-5 w-5 text-graphite-500" strokeWidth={1.75} aria-hidden="true" />
        </Link>
      )}

      <section className="rounded-xl border border-mist-200 bg-white p-6 sm:p-8">
        <h2 className="font-semibold">{a.security}</h2>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          <ButtonLink href="/redefinir-senha" variant="secondary">
            <KeyRound className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            {a.changePassword}
          </ButtonLink>
          <form action={signOut}>
            <Button type="submit" variant="ghost" className="w-full text-red-600 hover:bg-red-50">
              <LogOut className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              {a.logout}
            </Button>
          </form>
        </div>
      </section>

      <section className="rounded-xl border border-mist-200 bg-white p-6 sm:p-8">
        <h2 className="font-semibold">{a.privacy}</h2>
        <div className="mt-5 space-y-5">
          <div>
            <a href="/api/conta/exportar" className="inline-flex min-h-[40px] items-center gap-2 text-sm font-medium text-brand hover:text-brand-dark">
              <Download className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              {a.exportData}
            </a>
            <p className="mt-1 text-xs text-graphite-500">{a.exportHint}</p>
          </div>
          <div className="border-t border-mist-200 pt-5">
            <DeleteAccount t={a} cancel={t.app.common.cancel} />
          </div>
        </div>
      </section>
    </div>
  );
}
