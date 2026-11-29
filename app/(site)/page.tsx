import {
  ArrowRight,
  BarChart3,
  Bike,
  CalendarDays,
  Car,
  Check,
  ChevronDown,
  ClipboardList,
  Cloud,
  Cpu,
  FileText,
  History,
  BadgeCheck,
  CheckCircle2,
  Headset,
  Layers,
  MapPin,
  MessageCircle,
  Settings,
  ShieldCheck,
  Tractor,
  Truck,
  Users,
  type LucideIcon,
} from "lucide-react";
import clsx from "clsx";
import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { SpecialtyEmblem } from "@/components/brand/logo-v2";
import { AssistantConsole } from "@/components/site/assistant-console";
import { getDictionary } from "@/lib/i18n/server";
import { getPublicPlans } from "@/lib/plans";
import { getPygRate } from "@/lib/currency";
import { Pricing } from "@/components/site/pricing";
import { PhoneShot } from "@/components/site/phone-shot";
import { supportWhatsapp } from "@/lib/support";
import Image from "next/image";

export const metadata: Metadata = { alternates: { canonical: "/" } };

const specialtyIcons: Record<string, LucideIcon> = { motos: Bike, carros: Car, caminhoes: Truck, maquinas: Tractor };

const featureIcons: Record<string, LucideIcon> = {
  ai: Cpu,
  layers: Layers,
  gear: Settings,
  calendar: CalendarDays,
  chart: BarChart3,
  cloud: Cloud,
  history: History,
  users: Users,
  clipboard: ClipboardList,
  file: FileText,
};

/** Fundo escuro da identidade v2: preto com brilho roxo. */
const darkBg = "bg-[#0B0414] bg-[radial-gradient(90%_60%_at_15%_0%,rgba(138,18,214,.35)_0%,transparent_60%),radial-gradient(70%_50%_at_100%_100%,rgba(138,18,214,.22)_0%,transparent_70%)]";

function SectionHeading({ eyebrow, title, subtitle, tone = "dark", center }: { eyebrow: string; title: string; subtitle?: string; tone?: "dark" | "light"; center?: boolean }) {
  return (
    <div className={clsx("max-w-2xl", center && "mx-auto text-center")}>
      <p className={clsx("eyebrow", tone === "light" ? "text-accent" : "text-brand")}>{eyebrow}</p>
      <h2 className={clsx("h-display mt-3 text-3xl leading-[1.1] sm:text-4xl", tone === "light" ? "text-white" : "text-graphite")}>{title}</h2>
      {subtitle && <p className={clsx("mt-4 text-base leading-relaxed sm:text-lg", tone === "light" ? "text-white/70" : "text-graphite-600")}>{subtitle}</p>}
    </div>
  );
}

export default async function HomePage() {
  const [{ t, locale }, plans, pyg] = await Promise.all([getDictionary(), getPublicPlans(), getPygRate()]);
  const demoHref = `https://wa.me/${supportWhatsapp()}?text=${encodeURIComponent(t.hero.demoMsg)}`;
  const shot = (name: string) => `/site/${locale}/${name}.jpg`;
  const trustIcons: Record<string, LucideIcon> = { pin: MapPin, support: Headset, shield: ShieldCheck, badge: BadgeCheck };

  return (
    <>
      {/* PRIMEIRA TELA */}
      <section id="inicio" className={clsx("relative overflow-hidden text-white", darkBg)}>
        <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-brand to-transparent" aria-hidden="true" />
        <div className="container relative grid gap-10 py-12 sm:py-16 lg:grid-cols-[1fr_1.05fr] lg:items-center lg:py-24">
          <div className="order-2 text-center lg:order-1 lg:text-left">
            <p className="flex items-center justify-center gap-3 font-display text-[11px] font-bold uppercase tracking-[0.14em] text-white/85 sm:text-xs sm:tracking-[0.22em] lg:justify-start" data-testid="hero-slogan">
              <span className="hidden h-0.5 w-6 bg-accent sm:block" aria-hidden="true" />
              {t.hero.slogan}
              <span className="hidden h-0.5 w-6 bg-accent sm:block" aria-hidden="true" />
            </p>
            <h1 className="h-display mt-5 bg-gradient-to-b from-white via-[#E9E6EE] to-[#A9A3B5] bg-clip-text text-[2.4rem] leading-[1.05] text-transparent sm:text-5xl lg:text-[3.6rem]">
              {t.hero.title}
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-[17px] leading-relaxed text-white/75 lg:mx-0">{t.hero.subtitle}</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center lg:justify-start">
              <ButtonLink href={t.auth.paths.signup} size="lg">
                {t.hero.primary}
                <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              </ButtonLink>
              <ButtonLink href={demoHref} size="lg" variant="outline-light" data-testid="hero-demo">
                <MessageCircle className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                {t.hero.demo}
              </ButtonLink>
            </div>
            <p className="mt-4 text-sm text-white/60">{t.hero.note}</p>
          </div>
          <div className="relative order-1 mx-auto w-full max-w-[340px] sm:max-w-[520px] lg:order-2 lg:mr-0" data-testid="hero-shots">
            <div className="flex items-start justify-center">
              <PhoneShot src={shot("hero-diagnostico")} alt={t.hero.shotDiagnosis} priority className="z-10 w-[47%] max-w-[255px] -rotate-[4deg]" />
              <PhoneShot src={shot("hero-presupuesto")} alt={t.hero.shotQuote} priority className="-ml-[7%] mt-12 w-[47%] max-w-[255px] rotate-[4deg]" />
            </div>
            <p className="absolute left-0 top-[16%] z-20 hidden items-center gap-2 rounded-full border border-white/15 bg-[#160A26]/90 px-3.5 py-2 text-[13px] font-semibold text-white shadow-lg backdrop-blur sm:inline-flex">
              <Cpu className="h-4 w-4 text-accent" strokeWidth={1.75} aria-hidden="true" />
              {t.hero.badgeDiagnosis}
            </p>
            <p className="absolute bottom-[10%] right-0 z-20 inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-2 text-[13px] font-semibold text-graphite shadow-lg">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" strokeWidth={2} aria-hidden="true" />
              {t.hero.badgeQuote}
            </p>
          </div>
        </div>

        {/* Faixa de recursos */}
        <div className="border-t border-white/10 bg-black/30">
          <ul className="container grid grid-cols-2 gap-x-4 gap-y-4 py-6 sm:grid-cols-3 lg:grid-cols-6" data-testid="capabilities">
            {t.capabilities.map((c) => {
              const Icon = featureIcons[c.icon] ?? Cpu;
              return (
                <li key={c.label} className="flex items-center gap-3 text-sm font-medium leading-snug text-white/90">
                  <Icon className="h-7 w-7 shrink-0 text-accent" strokeWidth={1.5} aria-hidden="true" />
                  {c.label}
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* ESPECIALIDADES */}
      <section id="especialidades" className={clsx("scroll-mt-20 py-20 text-white sm:py-28", darkBg)}>
        <div className="container">
          <SectionHeading eyebrow={t.specialties.eyebrow} title={t.specialties.title} subtitle={t.specialties.subtitle} tone="light" />
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4" data-testid="specialties">
            {t.specialties.items.map((s) => {
              const Icon = specialtyIcons[s.key] ?? Car;
              return (
                <article key={s.key} data-reveal className="flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04] ring-1 ring-inset ring-brand/20">
                  <div className="bg-[#0B0414] px-6 pt-5">
                    <SpecialtyEmblem specialty={s.key as "motos" | "carros" | "caminhoes" | "maquinas"} label={s.brand} locale={locale} />
                  </div>
                  <div className="flex flex-1 flex-col p-6 pt-4">
                    <h3 className="flex items-center gap-2.5 text-lg font-semibold">
                      <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-brand/25 text-accent">
                        <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                      </span>
                      {s.title}
                    </h3>
                    <p className="mt-3 flex-1 text-[15px] leading-relaxed text-white/75">{s.text}</p>
                    <dl className="mt-5 space-y-2 border-t border-white/10 pt-4 text-sm">
                      <div className="flex justify-between gap-3">
                        <dt className="text-white/60">{t.specialties.codes}</dt>
                        <dd className="text-right font-medium text-white">{s.codes}</dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt className="text-white/60">{t.specialties.plans}</dt>
                        <dd className="text-right font-semibold text-accent">{s.plans}</dd>
                      </div>
                    </dl>
                  </div>
                </article>
              );
            })}
          </div>
          <div className="mt-8 rounded-2xl border border-white/10 bg-white/[0.04] p-6 sm:p-8">
            <h3 className="font-semibold">{t.specialties.combosTitle}</h3>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {t.specialties.combos.map((c) => (
                <li key={c.label} className="flex items-center justify-between gap-4 rounded-lg bg-white/[0.06] px-4 py-3 text-sm">
                  <span className="font-medium">{c.label}</span>
                  <span className="shrink-0 font-mono text-xs font-medium uppercase tracking-wider text-accent">{c.plan}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm text-white/65">{t.specialties.note}</p>
            <ButtonLink href="#planos" variant="outline-light" className="mt-6">
              {t.nav.pricing}
              <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            </ButtonLink>
          </div>
        </div>
      </section>

      {/* A PLATAFORMA */}
      <section id="plataforma" className="scroll-mt-20 bg-white py-20 sm:py-28">
        <div id="funcionalidades" className="container">
          <SectionHeading eyebrow={t.features.eyebrow} title={t.features.title} subtitle={t.features.subtitle} />
          <div className="mt-12 grid gap-px overflow-hidden rounded-xl border border-mist-200 bg-mist-200 sm:grid-cols-2 lg:grid-cols-4" data-testid="platform-features">
            {t.features.items.map((f) => {
              const Icon = featureIcons[f.icon] ?? Cpu;
              return (
                <article key={f.title} data-reveal className="bg-white p-6 sm:p-7">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-brand-deep text-accent">
                    <Icon className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 text-[16px] font-semibold">{f.title}</h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-graphite-600">{f.text}</p>
                </article>
              );
            })}
          </div>
          <h3 className="mt-14 font-display text-xl font-semibold">{t.features.audienceTitle}</h3>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {t.features.audiences.map((a) => (
              <a key={a.href} href={a.href} className="group flex items-start justify-between gap-4 rounded-xl border border-mist-200 p-6 transition-colors hover:border-brand">
                <span>
                  <span className="block text-[17px] font-semibold">{a.title}</span>
                  <span className="mt-1.5 block text-[15px] leading-relaxed text-graphite-600">{a.text}</span>
                </span>
                <ArrowRight className="mt-1 h-5 w-5 shrink-0 text-brand transition-transform group-hover:translate-x-0.5" strokeWidth={1.75} aria-hidden="true" />
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* WHATSAPP: orçamento, fotos, cobrança e revisões */}
      <section id="whatsapp" className="scroll-mt-20 bg-mist py-20 sm:py-28" data-testid="wa-section">
        <div className="container">
          <SectionHeading eyebrow={t.wa.eyebrow} title={t.wa.title} subtitle={t.wa.subtitle} center />
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {t.wa.items.map((it) => (
              <article key={it.title} className="flex flex-col overflow-hidden rounded-2xl border border-mist-200 bg-white" data-reveal>
                <div className="flex h-[210px] items-center justify-center bg-gradient-to-b from-brand-soft/60 to-white p-4">
                  <Image src={shot(it.img)} alt="" width={780} height={400} sizes="(min-width: 1024px) 280px, 90vw" className="h-auto max-h-full w-full rounded-lg border border-mist-200 object-contain shadow-card" />
                </div>
                <div className="flex-1 p-6">
                  <h3 className="text-[17px] font-semibold">{it.title}</h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-graphite-600">{it.text}</p>
                </div>
              </article>
            ))}
          </div>
          <div className="mt-10 flex flex-col justify-center gap-3 sm:flex-row">
            <ButtonLink href="#planos" size="lg">
              {t.nav.pricing}
              <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            </ButtonLink>
            <ButtonLink href={demoHref} size="lg" variant="secondary">
              <MessageCircle className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              {t.hero.demo}
            </ButtonLink>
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
          <div id="assistente" className="w-full max-w-md scroll-mt-24 lg:ml-auto">
            <AssistantConsole t={t.console} locale={locale} />
          </div>
        </div>
      </section>

      {/* MOTORISTAS */}
      <section id="mecanicos" className={clsx("relative py-20 text-white sm:py-28", darkBg)}>
        <div className="container grid gap-12 lg:grid-cols-2 lg:items-center">
          <figure className="rounded-2xl border border-white/10 bg-white text-graphite shadow-[0_20px_60px_rgba(0,0,0,.45)]" data-reveal>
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
            <SectionHeading eyebrow={t.drivers.eyebrow} title={t.drivers.title} subtitle={t.drivers.text} tone="light" />
            <ul className="mt-8 space-y-3.5">
              {t.drivers.items.map((item) => (
                <li key={item} className="flex items-start gap-3 text-[15px] text-white/85">
                  <Check className="mt-0.5 h-5 w-5 shrink-0 text-accent" strokeWidth={2} aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* OFICINAS */}
      <section id="oficinas" className="relative bg-[#12071F] py-20 text-white sm:py-28">
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-brand/70 to-transparent" aria-hidden="true" />
        <div className="container grid gap-12 lg:grid-cols-2 lg:items-center">
          <div className="lg:order-1">
            <SectionHeading eyebrow={t.workshops.eyebrow} title={t.workshops.title} subtitle={t.workshops.text} tone="light" />
            <ul className="mt-8 grid gap-3 sm:grid-cols-2">
              {t.workshops.items.map((item) => (
                <li key={item} className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-4 text-[15px] text-white/85" data-reveal>
                  <Check className="mt-0.5 h-5 w-5 shrink-0 text-accent" strokeWidth={2} aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
            <ButtonLink href={`${t.auth.paths.signup}?perfil=oficina&plano=business`} size="lg" className="mt-9">
              {t.pricing.ctaPaid.replace("{plan}", "BUSINESS")}
              <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            </ButtonLink>
          </div>
          <figure className="rounded-2xl border border-white/10 bg-white/[0.05] ring-1 ring-inset ring-brand/20 lg:order-2" data-reveal>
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
      <section id="planos" className={clsx("relative scroll-mt-16 py-20 text-white sm:py-28", darkBg)}>
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-brand/70 to-transparent" aria-hidden="true" />
        <div className="container">
          <SectionHeading eyebrow={t.pricing.eyebrow} title={t.pricing.title} subtitle={t.pricing.subtitle} center tone="light" />
          <div className="mt-10">
            <Pricing t={t.pricing} plans={plans} locale={locale} basePath={t.auth.paths.signup} pyg={pyg} tone="dark" segmented />
          </div>
        </div>
      </section>

      {/* CONFIANÇA */}
      <section className="border-b border-mist-200 bg-white py-14" data-testid="trust">
        <ul className="container grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {t.trust.items.map((it) => {
            const Icon = trustIcons[it.icon] ?? BadgeCheck;
            return (
              <li key={it.title} className="flex items-start gap-4">
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-deep text-accent">
                  <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-[16px] font-semibold">{it.title}</span>
                  <span className="mt-1 block text-[14px] leading-relaxed text-graphite-600">{it.text}</span>
                </span>
              </li>
            );
          })}
        </ul>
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
          <div className={clsx("relative overflow-hidden rounded-2xl px-7 py-14 text-center sm:px-14", darkBg)}>
            <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-transparent via-accent to-transparent" aria-hidden="true" />
            <h2 className="h-display mx-auto max-w-2xl text-3xl text-white sm:text-4xl">{t.cta.title}</h2>
            <p className="mx-auto mt-4 max-w-lg text-white/60">{t.cta.text}</p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <ButtonLink href={t.auth.paths.signup} size="lg">
                {t.cta.button}
                <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              </ButtonLink>
              <ButtonLink href={demoHref} size="lg" variant="outline-light" data-testid="cta-demo">
                <MessageCircle className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                {t.cta.demo}
              </ButtonLink>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
