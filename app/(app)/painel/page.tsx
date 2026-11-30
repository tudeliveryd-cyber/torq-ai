import type { Metadata } from "next";
import Link from "@/components/app/app-link";
import { ArrowRight, BookOpen, Car, ChevronRight, MessageSquareText, Plus, Wrench } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { getDictionary } from "@/lib/i18n/server";
import { fmt } from "@/lib/i18n/format";
import { createClient, getProfile, requireUser } from "@/lib/supabase/server";
import { getUsage } from "@/lib/usage";
import { getMyWorkshop } from "@/lib/workshop";
import { InviteResponse } from "@/components/workshop/team";
import { vehicleLabel, type Conversation, type Vehicle } from "@/lib/supabase/types";
import { formatDate, formatRelative } from "@/lib/format";
import { helpContent } from "@/lib/help";
import { WorkshopOverview } from "@/components/app/workshop-overview";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDictionary();
  return { title: t.app.nav.dashboard };
}

export default async function DashboardPage() {
  const user = await requireUser("/painel");
  const supabase = await createClient();
  const [{ t, locale }, profile, usage, mine, { data: vehicles }, { data: conversations }, { data: inviteRows }] = await Promise.all([
    getDictionary(),
    getProfile(),
    getUsage(supabase, user.id),
    getMyWorkshop(),
    supabase.from("vehicles").select("*").order("created_at", { ascending: false }).limit(4),
    supabase.from("conversations").select("*").order("updated_at", { ascending: false }).limit(5),
    // Convites para equipes (função da migração 13; sem ela, nenhum convite aparece)
    supabase.rpc("workshop_invites_mine"),
  ]);
  const invites = (Array.isArray(inviteRows) ? inviteRows : []) as { id: string; workshop_name: string; invited_by_name: string | null }[];
  const d = t.app.dashboard;
  // Integrante da equipe de uma oficina (não é o responsável): a tela explica o que está liberado
  const staffOf = mine?.workshop && mine.role === "staff" ? mine.workshop.name : null;
  const firstName = profile?.full_name?.split(" ")[0];
  const isWorkshop = profile?.account_type === "workshop";
  const pct = usage?.limit ? Math.min(100, Math.round((usage.used / usage.limit) * 100)) : 0;
  const vehicleMap = new Map(((vehicles ?? []) as Vehicle[]).map((v) => [v.id, v]));

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-8 sm:py-10">
      <section className="relative overflow-hidden rounded-xl bg-brand-deep px-5 py-6 text-white sm:px-8 sm:py-7">
        <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-brand/30 blur-3xl" aria-hidden="true" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <h1 className="h-display text-[26px] leading-tight sm:text-3xl">{firstName ? fmt(d.greeting, { name: firstName }) : d.greetingNoName}</h1>
            <p className="mt-1.5 text-[15px] text-white/70">{isWorkshop ? d.subtitleWorkshop : d.subtitle}</p>
            <p className="mt-3 text-[13px] font-medium text-accent" data-testid="painel-date">
              {((x) => x.charAt(0).toUpperCase() + x.slice(1))(new Intl.DateTimeFormat(locale === "pt" ? "pt-BR" : "es-PY", { timeZone: "America/Asuncion", weekday: "long", day: "numeric", month: "long" }).format(new Date()))}
              {mine?.workshop ? ` · ${mine.workshop.name}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 self-start sm:self-center">
            {isWorkshop && !mine?.workshop && (
              <ButtonLink href="/oficina" variant="outline-light">
                <Wrench className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                {d.workshopArea}
              </ButtonLink>
            )}
            <ButtonLink href="/assistente">
              <MessageSquareText className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              {d.newConsult}
            </ButtonLink>
          </div>
        </div>
      </section>

      {profile?.specialties && !profile.specialties_confirmed_at && (
        <section className="rounded-xl border border-accent/50 bg-accent/10 p-6" data-testid="specialties-notice">
          <h2 className="font-semibold">{t.app.account.specialties.confirmTitle}</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-graphite-600">{t.app.account.specialties.confirmText}</p>
          <ButtonLink href="/conta#especialidades" size="sm" className="mt-4">
            {t.app.account.specialties.confirmButton}
          </ButtonLink>
        </section>
      )}

      {!mine?.workshop && invites.map((inv) => (
        <section key={inv.id} className="rounded-xl border border-brand/40 bg-brand-soft p-6" data-testid="invite-notice">
          <h2 className="font-semibold">{fmt(d.inviteTitle, { name: inv.workshop_name })}</h2>
          <p className="mt-1 text-[15px] text-graphite-600">{fmt(d.inviteText, { by: inv.invited_by_name || inv.workshop_name })}</p>
          <div className="mt-4">
            <InviteResponse id={inv.id} accept={d.inviteAccept} decline={d.inviteDecline} errors={t.app.workshop.errors} />
          </div>
        </section>
      ))}

      {usage?.plan.id === "free" && !staffOf && (
        <section className="flex flex-col gap-4 rounded-xl border border-accent/60 bg-accent/10 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold">{d.noPlanTitle}</h2>
            <p className="mt-1 text-[15px] text-graphite-600">{d.noPlanText}</p>
          </div>
          <ButtonLink href="/conta/assinatura" className="shrink-0 self-start sm:self-center">{d.noPlanCta}</ButtonLink>
        </section>
      )}

      {usage?.plan.id === "free" && staffOf && (
        <section className="flex flex-col gap-4 rounded-xl border border-mist-200 bg-white p-6 sm:flex-row sm:items-center sm:justify-between" data-testid="team-notice">
          <div>
            <h2 className="font-semibold">{fmt(d.teamTitle, { name: staffOf })}</h2>
            <p className="mt-1 text-[15px] text-graphite-600">{d.teamText}</p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2 self-start sm:self-center">
            <ButtonLink href="/oficina">{d.teamCta}</ButtonLink>
            <ButtonLink href="/conta/assinatura" variant="secondary">{d.teamPlans}</ButtonLink>
          </div>
        </section>
      )}

      {mine?.workshop && <WorkshopOverview supabase={supabase} ws={mine.workshop} isOwner={mine.role === "owner"} canWrite={mine.canWrite} d={d.overview} actions={t.app.workshop.home} locale={locale} />}

      {usage && usage.plan.id !== "free" && (
        <section className="rounded-xl border border-mist-200 bg-white p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="eyebrow text-graphite-500">{usage.plan.quota_unit === "diagnosis" ? d.usageTitleDiag : d.usageTitle}</p>
            <p className="text-sm text-graphite-600">{fmt(d.plan, { plan: usage.plan.name })}</p>
          </div>
          {usage.shared && (
            <p className="mt-2 text-sm text-graphite-600" data-testid="usage-shared">{fmt(d.usageShared, { name: usage.sponsorName ?? "" })}</p>
          )}
          <p className="mt-3 h-display text-3xl">
            {usage.limit === null
              ? usage.used === 1 ? d.usageUnlimitedOne : fmt(d.usageUnlimited, { used: usage.used })
              : fmt(d.usageOf, { used: usage.used, limit: usage.limit })}
          </p>
          {usage.limit !== null && (
            <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-mist" role="progressbar" aria-label={d.usageTitle} aria-valuenow={usage.used} aria-valuemin={0} aria-valuemax={usage.limit}>
              <div className={pct >= 90 ? "h-full bg-red-500" : "h-full bg-brand"} style={{ width: `${pct}%` }} />
            </div>
          )}
          <p className="mt-3 text-xs text-graphite-500">{fmt(d.usageReset, { date: formatDate(usage.resetsAt, locale, "America/Asuncion") })}</p>
          {usage.percent !== null && usage.percent >= 80 && (
            <p
              className={usage.percent >= 100 ? "mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800" : "mt-4 rounded-lg bg-accent/15 px-4 py-3 text-sm text-graphite"}
              role="status"
              data-testid={usage.percent >= 100 ? "usage-alert-100" : "usage-alert-80"}
            >
              {usage.percent >= 100
                ? usage.plan.quota_unit === "diagnosis" ? d.usageFullDiag : d.usageFull
                : fmt(usage.plan.quota_unit === "diagnosis" ? d.usageHighDiag : d.usageHigh, { p: usage.percent, n: usage.remaining ?? 0 })}{" "}
              {usage.plan.quota_unit === "diagnosis" ? (
                <a href="/conta/assinatura#extras" className="font-medium underline" data-testid="buy-extra-link">{d.buyExtra}</a>
              ) : (
                <a href="/conta/assinatura" className="font-medium underline">{d.seePlans}</a>
              )}
            </p>
          )}
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-mist-200 bg-white">
          <div className="flex items-center justify-between border-b border-mist-200 px-6 py-4">
            <h2 className="font-semibold">{d.vehiclesTitle}</h2>
            <Link href="/garagem" className="tap text-sm text-brand hover:text-brand-dark">{t.app.common.seeAll}</Link>
          </div>
          {vehicles?.length ? (
            <ul className="divide-y divide-mist-200">
              {(vehicles as Vehicle[]).map((v) => (
                <li key={v.id}>
                  <Link href={`/garagem/${v.id}`} className="flex items-center gap-4 px-6 py-4 hover:bg-mist/50">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-mist-200">
                      <Car className="h-5 w-5 text-graphite-600" strokeWidth={1.5} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{vehicleLabel(v)}</span>
                      <span className="block text-xs text-graphite-500">
                        {v.mileage.toLocaleString(locale === "pt" ? "pt-BR" : "es-PY")} {t.app.garage.km}
                        {v.plate ? ` · ${v.plate}` : ""}
                      </span>
                    </span>
                    <ArrowRight className="h-4 w-4 text-graphite-500" strokeWidth={1.75} aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="p-6">
              <p className="text-sm leading-relaxed text-graphite-600">{d.noVehicles}</p>
              <ButtonLink href="/garagem/novo" variant="secondary" size="sm" className="mt-4">
                <Plus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                {d.addVehicle}
              </ButtonLink>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-mist-200 bg-white">
          <div className="flex items-center justify-between border-b border-mist-200 px-6 py-4">
            <h2 className="font-semibold">{d.recentTitle}</h2>
            <Link href="/assistente" className="tap text-sm text-brand hover:text-brand-dark">{t.app.common.seeAll}</Link>
          </div>
          {conversations?.length ? (
            <ul className="divide-y divide-mist-200">
              {(conversations as Conversation[]).map((c) => {
                const v = c.vehicle_id ? vehicleMap.get(c.vehicle_id) : undefined;
                return (
                  <li key={c.id}>
                    <Link href={`/assistente/${c.id}`} className="block px-6 py-4 hover:bg-mist/50">
                      <span className="block truncate text-sm font-medium">{c.title || t.app.assistant.untitled}</span>
                      <span className="mt-0.5 block truncate text-xs text-graphite-500">
                        {formatRelative(c.updated_at, locale)}
                        {v ? ` · ${v.make} ${v.model}` : ""}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="p-6 text-sm text-graphite-600">{d.noConversations}</p>
          )}
        </section>
      </div>

      {/* Centro de ajuda: manual, tutoriais e perguntas frequentes */}
      <Link href="/ajuda" className="flex items-center gap-4 rounded-xl border border-mist-200 bg-white p-5 transition-colors hover:border-graphite-500 sm:p-6" data-testid="help-card">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-soft">
          <BookOpen className="h-5 w-5 text-brand" strokeWidth={1.75} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{helpContent(locale).dashboardCard}</span>
          <span className="mt-0.5 block text-sm text-graphite-600">{helpContent(locale).dashboardCardHint}</span>
        </span>
        <ChevronRight className="h-5 w-5 text-graphite-500" strokeWidth={1.75} aria-hidden="true" />
      </Link>
    </div>
  );
}
