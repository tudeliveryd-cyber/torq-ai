import Link from "next/link";
import { LogoV2 } from "@/components/brand/logo-v2";
import type { Dictionary } from "@/lib/i18n/dictionaries/pt";

export function SiteFooter({ t }: { t: Dictionary }) {
  const year = new Date().getFullYear();
  return (
    <footer className="relative bg-[#0B0414] text-white/70">
      <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-brand to-transparent" />
      <div className="container grid grid-cols-3 gap-x-4 gap-y-10 py-12 md:grid-cols-[1.4fr_1fr_1fr_1fr] md:gap-10 md:py-14">
        <div className="col-span-3 flex flex-col items-center text-center md:col-span-1 md:items-start md:text-left">
          <LogoV2 size="footer" />
          <p className="mt-4 font-display text-[11px] font-bold uppercase tracking-[0.16em] text-accent">{t.hero.slogan}</p>
          <p className="mt-2 max-w-xs text-sm leading-relaxed text-white/60">{t.footer.tagline}</p>
        </div>
        <div>
          <h2 className="eyebrow mb-3 text-[11px] text-white/60 md:mb-4">{t.footer.product}</h2>
          <ul className="space-y-0.5 text-[13px] md:space-y-1 md:text-sm">
            <li><Link href="/#assistente" className="inline-block py-1.5 hover:text-white">{t.nav.assistant}</Link></li>
            <li><Link href="/#funcionalidades" className="inline-block py-1.5 hover:text-white">{t.nav.features}</Link></li>
            <li><Link href="/#planos" className="inline-block py-1.5 hover:text-white">{t.nav.pricing}</Link></li>
          </ul>
        </div>
        <div>
          <h2 className="eyebrow mb-3 text-[11px] text-white/60 md:mb-4">{t.footer.company}</h2>
          <ul className="space-y-0.5 text-[13px] md:space-y-1 md:text-sm">
            <li><Link href="/#mecanicos" className="inline-block py-1.5 hover:text-white">{t.nav.drivers}</Link></li>
            <li><Link href="/#oficinas" className="inline-block py-1.5 hover:text-white">{t.nav.workshops}</Link></li>
          </ul>
        </div>
        <div>
          <h2 className="eyebrow mb-3 text-[11px] text-white/60 md:mb-4">{t.footer.legal}</h2>
          <ul className="space-y-0.5 text-[13px] md:space-y-1 md:text-sm">
            <li><Link href={t.auth.paths.terms} className="inline-block py-1.5 hover:text-white">{t.footer.terms}</Link></li>
            <li><Link href={t.auth.paths.privacy} className="inline-block py-1.5 hover:text-white">{t.footer.privacy}</Link></li>
            <li><Link href={t.auth.paths.contact} className="inline-block py-1.5 hover:text-white">{t.footer.contact}</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/[0.06]">
        <div className="container flex flex-col items-center gap-1.5 py-6 text-center text-xs text-white/60 sm:flex-row sm:justify-between sm:text-left">
          <span>© {year} TORQ AI. {t.footer.rights}</span>
          <a href="https://araujotechsistemas.com" target="_blank" rel="noopener noreferrer" className="tap gap-1 hover:text-white/70">
            {t.footer.developedBy} <span className="font-medium text-white/60">Araújo Tech</span>
          </a>
        </div>
      </div>
    </footer>
  );
}
