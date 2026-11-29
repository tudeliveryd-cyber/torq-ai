import type { Metadata } from "next";
import Link from "@/components/app/app-link";
import { BookOpen, ChevronDown, Download, Lightbulb, LifeBuoy, ListChecks, MessageCircle, Smartphone } from "lucide-react";
import { PageHeader } from "@/components/app/app-shell";
import { getDictionary } from "@/lib/i18n/server";
import { getProfile, requireUser } from "@/lib/supabase/server";
import { MANUAL_MOBILE, MANUAL_PRINT, helpContent } from "@/lib/help";

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await getDictionary();
  return { title: helpContent(locale).title };
}

export default async function HelpPage() {
  await requireUser("/ajuda");
  const [{ t, locale }, profile] = await Promise.all([getDictionary(), getProfile()]);
  const h = helpContent(locale);
  const isWorkshop = profile?.account_type === "workshop";
  const whatsapp = process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP?.replace(/\D/g, "");
  const tutorials = h.tutorials.filter((x) => !x.workshop || isWorkshop);

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-8 sm:py-10">
      <PageHeader title={h.title} subtitle={h.subtitle} />

      {/* Manual */}
      <section className="relative overflow-hidden rounded-xl bg-brand-deep p-6 text-white sm:p-8" data-testid="help-manual">
        <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-brand/30 blur-3xl" aria-hidden="true" />
        <div className="relative">
          <BookOpen className="h-6 w-6 text-accent" strokeWidth={1.75} aria-hidden="true" />
          <h2 className="mt-3 font-display text-xl font-bold tracking-wide">{h.manualTitle}</h2>
          <p className="mt-1 text-sm text-white/70">{h.manualText}</p>
          {h.manualLangNote && <p className="mt-1 text-xs text-white/60">{h.manualLangNote}</p>}
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <a href={MANUAL_MOBILE} target="_blank" rel="noopener" className="flex items-center gap-3 rounded-lg bg-white/10 p-4 hover:bg-white/15" data-testid="manual-mobile">
              <Smartphone className="h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span><span className="block text-sm font-semibold">{h.manualMobile}</span><span className="block text-xs text-white/60">{h.manualMobileHint}</span></span>
            </a>
            <a href={MANUAL_PRINT} target="_blank" rel="noopener" className="flex items-center gap-3 rounded-lg bg-white/10 p-4 hover:bg-white/15" data-testid="manual-print">
              <Download className="h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span><span className="block text-sm font-semibold">{h.manualPrint}</span><span className="block text-xs text-white/60">{h.manualPrintHint}</span></span>
            </a>
          </div>
        </div>
      </section>

      {/* Tutoriais */}
      <section className="rounded-xl border border-mist-200 bg-white" data-testid="help-tutorials">
        <h2 className="flex items-center gap-2 border-b border-mist-200 px-6 py-4 font-semibold">
          <ListChecks className="h-5 w-5 text-brand" strokeWidth={1.75} aria-hidden="true" />
          {h.tutorialsTitle}
        </h2>
        <div className="divide-y divide-mist-200">
          {tutorials.map((tu) => (
            <details key={tu.id} id={tu.id} className="group px-6 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex min-h-[52px] cursor-pointer items-center justify-between gap-3 py-3 text-sm font-medium">
                {tu.title}
                <ChevronDown className="h-4 w-4 shrink-0 text-graphite-500 transition-transform group-open:rotate-180" strokeWidth={1.75} aria-hidden="true" />
              </summary>
              <ol className="mb-4 space-y-2 text-sm text-graphite-700">
                {tu.steps?.map((s, i) => (
                  <li key={i} className="flex gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-soft text-xs font-semibold text-brand-dark">{i + 1}</span>
                    <span className="pt-0.5">{s}</span>
                  </li>
                ))}
              </ol>
            </details>
          ))}
        </div>
      </section>

      {/* Problemas e soluções */}
      <section className="rounded-xl border border-mist-200 bg-white" data-testid="help-faq">
        <h2 className="flex items-center gap-2 border-b border-mist-200 px-6 py-4 font-semibold">
          <LifeBuoy className="h-5 w-5 text-brand" strokeWidth={1.75} aria-hidden="true" />
          {h.faqTitle}
        </h2>
        <div className="divide-y divide-mist-200">
          {h.faq.map((f) => (
            <details key={f.id} id={`faq-${f.id}`} className="group px-6 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex min-h-[52px] cursor-pointer items-center justify-between gap-3 py-3 text-sm font-medium">
                {f.title}
                <ChevronDown className="h-4 w-4 shrink-0 text-graphite-500 transition-transform group-open:rotate-180" strokeWidth={1.75} aria-hidden="true" />
              </summary>
              <p className="mb-4 text-sm leading-relaxed text-graphite-700">{f.text}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Dicas */}
      <section className="rounded-xl border border-mist-200 bg-white p-6" data-testid="help-tips">
        <h2 className="flex items-center gap-2 font-semibold">
          <Lightbulb className="h-5 w-5 text-brand" strokeWidth={1.75} aria-hidden="true" />
          {h.tipsTitle}
        </h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {h.tips.map((tip) => (
            <div key={tip.id} className="rounded-lg border border-mist-200 p-4">
              <p className="text-sm font-semibold">{tip.title}</p>
              <p className="mt-1 text-sm text-graphite-600">{tip.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Suporte */}
      <section className="flex flex-col gap-4 rounded-xl border border-mist-200 bg-white p-6 sm:flex-row sm:items-center sm:justify-between" data-testid="help-support">
        <div>
          <h2 className="font-semibold">{h.supportTitle}</h2>
          <p className="mt-1 text-sm text-graphite-600">{h.supportText}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {whatsapp && (
            <a href={`https://wa.me/${whatsapp}`} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center gap-2 rounded-lg bg-brand px-4 text-sm font-medium text-white hover:bg-brand-dark">
              <MessageCircle className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              {h.supportWhatsapp}
            </a>
          )}
          <Link href={t.auth.paths.contact} className="inline-flex h-11 items-center rounded-lg border border-mist-200 px-4 text-sm font-medium hover:border-graphite-500">
            {h.supportContact}
          </Link>
        </div>
      </section>
    </div>
  );
}
