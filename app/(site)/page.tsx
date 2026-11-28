import { ArrowRight, AudioLines, Bike, Camera, Car, Check, ChevronDown, FileText, ScanLine, Search, Tractor, Truck, Wrench, type LucideIcon } from "lucide-react";
import clsx from "clsx";
import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { Photo } from "@/components/ui/photo";
import { AssistantConsole } from "@/components/site/assistant-console";
import { getDictionary } from "@/lib/i18n/server";
import { getPublicPlans } from "@/lib/plans";
import { getPygRate } from "@/lib/currency";
import { Pricing } from "@/components/site/pricing";

export const metadata: Metadata = { alternates: { canonical: "/" } };

const specialtyIcons: Record<string, LucideIcon> = { motos: Bike, carros: Car, caminhoes: Truck, maquinas: Tractor };

const featureIcons: Record<string, LucideIcon> = {
  search: Search,
  code: ScanLine,
  camera: Camera,
  audio: AudioLines,
  wrench: Wrench,
  file: FileText,
};

function SectionHeading({ eyebrow, title, subtitle, tone = "dark", center }: { eyebrow: string; title: string; subtitle?: string; tone?: "dark" | "light"; center?: boolean }) {
  return (
    <div className={clsx("max-w-2xl", center && "mx-auto text-center")}>
      <p className="eyebrow text-brand">{eyebrow}</p>
      <h2 className={clsx("h-display mt-3 text-3xl leading-[1.1] sm:text-4xl", tone === "light" ? "text-white" : "text-graphite")}>{title}</h2>
      {subtitle && <p className={clsx("mt-4 text-base leading-relaxed sm:text-lg", tone === "light" ? "text-white/60" : "text-graphite-600")}>{subtitle}</p>}
    </div>
  );
}

export default async function HomePage() {
  const [{ t, locale }, plans, pyg] = await Promise.all([getDictionary(), getPublicPlans(), getPygRate()]);
  const levelColor = (i: number) => ["bg-brand", "bg-graphite-500", "bg-mist-300"][i] ?? "bg-mist-300";

  return (
    <>
      {/* HERO + ACESSO AO ASSISTENTE */}
      <section id="assistente" className="relative overflow-hidden bg-graphite text-white">
        <div className="absolute inset-y-0 right-0 hidden w-[55%] lg:block">
          {process.env.NEXT_PUBLIC_HERO_PHOTO ? (
            <Photo src="/images/hero-engine.jpg" alt={t.hero.photoAlt} priority className="h-full w-full" sizes="55vw" />
          ) : (
            <div className="h-full w-full bg-[radial-gradient(120%_90%_at_85%_20%,#24093F_0%,#17191D_60%)]" aria-hidden="true" />
          )}
          <div className="absolute inset-0 bg-[linear-gradient(90deg,#17191D_0%,rgba(23,25,29,.85)_35%,rgba(23,25,29,.35)_100%)]" />
        </div>

        <div className="container relative grid gap-12 py-16 sm:py-20 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:py-28">
          <div>
            <p className="eyebrow text-white/50">{t.hero.eyebrow}</p>
            <h1 className="h-display mt-4 text-[2.5rem] leading-[1.04] sm:text-5xl lg:text-[3.5rem]">{t.hero.title}</h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/65">{t.hero.subtitle}</p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <ButtonLink href="/cadastro" size="lg">
                {t.hero.primary}
                <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              </ButtonLink>
              <ButtonLink href="#como-funciona" size="lg" variant="outline-light">
                {t.hero.secondary}
              </ButtonLink>
            </div>
            <p className="mt-4 text-sm text-white/60">{t.hero.note}</p>
          </div>

          <div className="w-full max-w-md lg:ml-auto">
            <AssistantConsole t={t.console} locale={locale} />
          </div>
        </div>
      </section>

      {/* FAIXA DE CAPACIDADES */}
      <section className="border-b border-mist-200 bg-white">
        <ul className="container grid grid-cols-2 gap-x-6 gap-y-3 py-6 sm:flex sm:flex-wrap sm:items-center sm:justify-between">
          {t.capabilities.map((c) => (
            <li key={c} className="eyebrow flex items-center gap-2 text-graphite-600">
              <span className="h-1 w-1 rounded-full bg-brand" aria-hidden="true" />
              {c}
            </li>
          ))}
        </ul>
      </section>

      {/* ESPECIALIDADES */}
      <section id="especialidades" className="scroll-mt-20 bg-mist py-20 sm:py-28">
        <div className="container">
          <SectionHeading eyebrow={t.specialties.eyebrow} title={t.specialties.title} subtitle={t.specialties.subtitle} />
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-testid="specialties">
            {t.specialties.items.map((s) => {
              const Icon = specialtyIcons[s.key] ?? Car;
              return (
                <article key={s.key} className="flex flex-col rounded-xl border border-mist-200 bg-white p-6">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-lg bg-brand-soft text-brand">
                    <Icon className="h-6 w-6" strokeWidth={1.5} aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 text-lg font-semibold">{s.title}</h3>
                  <p className="mt-2 flex-1 text-[15px] leading-relaxed text-graphite-600">{s.text}</p>
                  <p className="mt-3 text-sm text-graphite-500">{s.examples}</p>
                  <dl className="mt-4 space-y-2 border-t border-mist-200 pt-4 text-sm">
                    <div className="flex justify-between gap-3">
                      <dt className="text-graphite-500">{t.specialties.codes}</dt>
                      <dd className="text-right font-medium">{s.codes}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-graphite-500">{t.specialties.plans}</dt>
                      <dd className="text-right font-medium text-brand">{s.plans}</dd>
                    </div>
                  </dl>
                </article>
              );
            })}
          </div>
          <div className="mt-8 rounded-xl border border-mist-200 bg-white p-6 sm:p-8">
            <h3 className="font-semibold">{t.specialties.combosTitle}</h3>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {t.specialties.combos.map((c) => (
                <li key={c.label} className="flex items-center justify-between gap-4 rounded-lg bg-mist/60 px-4 py-3 text-sm">
                  <span className="font-medium">{c.label}</span>
                  <span className="shrink-0 font-mono text-xs font-medium uppercase tracking-wider text-brand">{c.plan}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm text-graphite-600">{t.specialties.note}</p>
          </div>
        </div>
      </section>

      {/* FUNCIONALIDADES */}
      <section id="funcionalidades" className="bg-white py-20 sm:py-28">
        <div className="container">
          <SectionHeading eyebrow={t.features.eyebrow} title={t.features.title} subtitle={t.features.subtitle} />
          <div className="mt-14 grid gap-px overflow-hidden rounded-xl border border-mist-200 bg-mist-200 sm:grid-cols-2 lg:grid-cols-3">
            {t.features.items.map((f) => {
              const Icon = featureIcons[f.icon] ?? Search;
              return (
                <article key={f.title} className="bg-white p-7 sm:p-8">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-mist-200 text-graphite">
                    <Icon className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
                  </span>
                  <h3 className="mt-5 text-[17px] font-semibold">{f.title}</h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-graphite-600">{f.text}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* COMO FUNCIONA */}
      <section id="como-funciona" className="bg-mist py-20 sm:py-28">
        <div className="container grid gap-14 lg:grid-cols-2 lg:items-center">
          <div>
            <SectionHeading eyebrow={t.how.eyebrow} title={t.how.title} />
            <ol className="mt-10 space-y-8">
              {t.how.steps.map((s, i) => (
                <li key={s.title} className="flex gap-5">
                  <span className="font-mono text-sm font-medium text-brand">{String(i + 1).padStart(2, "0")}</span>
                  <div className="border-l border-mist-300 pl-5">
                    <h3 className="text-[17px] font-semibold">{s.title}</h3>
                    <p className="mt-1.5 text-[15px] leading-relaxed text-graphite-600">{s.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <figure className="rounded-xl border border-mist-200 bg-white shadow-card">
            <figcaption className="flex items-center justify-between border-b border-mist-200 px-6 py-4">
              <span className="eyebrow text-graphite-500">{t.how.sample.label}</span>
              <span className="font-mono text-[11px] text-graphite-500">TORQ-0001</span>
            </figcaption>
            <div className="space-y-6 p-6">
              <p className="text-sm font-medium text-graphite-600">{t.how.sample.vehicle}</p>
              <div className="flex items-start gap-4 rounded-lg bg-graphite p-4 text-white">
                <span className="rounded bg-brand px-2 py-1 font-mono text-sm font-medium">{t.how.sample.code}</span>
                <p className="text-sm leading-relaxed text-white/80">{t.how.sample.codeText}</p>
              </div>
              <div>
                <p className="eyebrow mb-3 text-graphite-500">{t.how.sample.causesTitle}</p>
                <ul className="divide-y divide-mist-200 rounded-lg border border-mist-200">
                  {t.how.sample.causes.map((c, i) => (
                    <li key={c.name} className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
                      <span>{c.name}</span>
                      <span className="flex items-center gap-2 font-mono text-xs text-graphite-600">
                        <span className={clsx("h-1.5 w-6 rounded-full", levelColor(i))} aria-hidden="true" />
                        {c.level}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="eyebrow mb-2 text-graphite-500">{t.how.sample.nextTitle}</p>
                <p className="text-sm leading-relaxed text-graphite">{t.how.sample.next}</p>
              </div>
              <p className="border-t border-mist-200 pt-4 text-xs text-graphite-500">{t.how.sample.disclaimer}</p>
            </div>
          </figure>
        </div>
      </section>

      {/* MOTORISTAS */}
      <section id="mecanicos" className="bg-white py-20 sm:py-28">
        <div className="container grid gap-12 lg:grid-cols-2 lg:items-center">
          <figure className="rounded-xl border border-mist-200 bg-white shadow-card">
            <figcaption className="flex items-center justify-between border-b border-mist-200 px-6 py-4">
              <span className="eyebrow text-graphite-500">{t.drivers.preview.label}</span>
              <span className="rounded bg-mist px-2 py-0.5 text-[11px] font-medium text-graphite-500">{t.drivers.preview.sample}</span>
            </figcaption>
            <div className="space-y-5 p-6">
              <p className="text-sm font-medium text-graphite-600">{t.drivers.preview.vehicle}</p>
              <div>
                <p className="eyebrow mb-1.5 text-graphite-500">{t.drivers.preview.symptomTitle}</p>
                <p className="text-sm leading-relaxed">{t.drivers.preview.symptom}</p>
              </div>
              <div>
                <p className="eyebrow mb-2 text-graphite-500">{t.drivers.preview.findingsTitle}</p>
                <ul className="divide-y divide-mist-200 rounded-lg border border-mist-200">
                  {t.drivers.preview.findings.map((f) => (
                    <li key={f} className="flex items-start gap-2.5 px-4 py-2.5 text-sm">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand" strokeWidth={2} aria-hidden="true" />
                      {f}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-lg bg-brand-soft/60 p-4">
                <p className="eyebrow mb-1.5 text-brand">{t.drivers.preview.recTitle}</p>
                <p className="text-sm leading-relaxed text-graphite">{t.drivers.preview.rec}</p>
              </div>
            </div>
          </figure>
          <div className="lg:pl-6">
            <SectionHeading eyebrow={t.drivers.eyebrow} title={t.drivers.title} subtitle={t.drivers.text} />
            <ul className="mt-8 space-y-3.5">
              {t.drivers.items.map((item) => (
                <li key={item} className="flex items-start gap-3 text-[15px]">
                  <Check className="mt-0.5 h-5 w-5 shrink-0 text-brand" strokeWidth={2} aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* OFICINAS */}
      <section id="oficinas" className="bg-graphite py-20 text-white sm:py-28">
        <div className="container grid gap-12 lg:grid-cols-2 lg:items-center">
          <div className="lg:order-1">
            <SectionHeading eyebrow={t.workshops.eyebrow} title={t.workshops.title} subtitle={t.workshops.text} tone="light" />
            <ul className="mt-8 grid gap-3 sm:grid-cols-2">
              {t.workshops.items.map((item) => (
                <li key={item} className="flex items-start gap-3 rounded-lg border border-white/10 p-4 text-[15px] text-white/85">
                  <Check className="mt-0.5 h-5 w-5 shrink-0 text-brand" strokeWidth={2} aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
            <ButtonLink href="/cadastro?perfil=oficina&plano=business" size="lg" className="mt-9">
              {t.pricing.ctaPaid.replace("{plan}", "BUSINESS")}
              <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            </ButtonLink>
          </div>
          <figure className="rounded-xl border border-white/10 bg-graphite-800 lg:order-2">
            <figcaption className="flex items-center justify-between border-b border-white/10 px-6 py-4">
              <span className="eyebrow text-white/50">{t.workshops.preview.label}</span>
              <span className="rounded bg-white/10 px-2 py-0.5 text-[11px] font-medium text-white/60">{t.workshops.preview.sample}</span>
            </figcaption>
            <div className="space-y-5 p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="font-mono text-lg font-medium text-white">{t.workshops.preview.number}</span>
                <span className="rounded-full border border-accent/40 bg-accent/10 px-2.5 py-0.5 text-xs font-medium text-accent">{t.workshops.preview.status}</span>
              </div>
              <div className="space-y-1 text-sm">
                <p className="font-medium text-white">{t.workshops.preview.client}</p>
                <p className="text-white/60">{t.workshops.preview.vehicle}</p>
              </div>
              <ul className="divide-y divide-white/10 rounded-lg border border-white/10">
                {t.workshops.preview.items.map((it) => (
                  <li key={it.name} className="flex items-center justify-between gap-4 px-4 py-2.5 text-sm text-white/80">
                    <span>{it.name}</span>
                    <span className="whitespace-nowrap font-mono text-xs text-white/70">{it.value}</span>
                  </li>
                ))}
              </ul>
              <div className="flex items-center justify-between border-t border-white/10 pt-4">
                <span className="text-sm text-white/60">{t.workshops.preview.totalLabel}</span>
                <span className="whitespace-nowrap font-mono text-base font-medium text-white">{t.workshops.preview.total}</span>
              </div>
              <p className="text-xs text-white/50">{t.workshops.preview.schedule}</p>
            </div>
          </figure>
        </div>
      </section>

      {/* PLANOS */}
      <section id="planos" className="bg-mist py-20 sm:py-28">
        <div className="container">
          <SectionHeading eyebrow={t.pricing.eyebrow} title={t.pricing.title} subtitle={t.pricing.subtitle} center />
          <div className="mt-10">
            <Pricing t={t.pricing} plans={plans} locale={locale} basePath="/cadastro" pyg={pyg} />
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="bg-white py-20 sm:py-28">
        <div className="container grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
          <SectionHeading eyebrow={t.faq.eyebrow} title={t.faq.title} />
          <div className="divide-y divide-mist-200 border-y border-mist-200">
            {t.faq.items.map((item) => (
              <details key={item.q} className="group py-5">
                <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-6 py-2 text-[16px] font-medium [&::-webkit-details-marker]:hidden">
                  {item.q}
                  <ChevronDown className="h-5 w-5 shrink-0 text-graphite-500 transition-transform group-open:rotate-180" strokeWidth={1.75} aria-hidden="true" />
                </summary>
                <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-graphite-600">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* CTA FINAL */}
      <section className="bg-white pb-20 sm:pb-28">
        <div className="container">
          <div className="relative overflow-hidden rounded-2xl bg-graphite-800 px-7 py-14 text-center sm:px-14">
            <div className="absolute inset-x-0 top-0 h-px bg-brand" aria-hidden="true" />
            <h2 className="h-display mx-auto max-w-2xl text-3xl text-white sm:text-4xl">{t.cta.title}</h2>
            <p className="mx-auto mt-4 max-w-lg text-white/60">{t.cta.text}</p>
            <ButtonLink href="/cadastro" size="lg" className="mt-8">
              {t.cta.button}
              <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            </ButtonLink>
          </div>
        </div>
      </section>
    </>
  );
}
