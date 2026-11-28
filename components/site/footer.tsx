import Link from "next/link";
import { LogoSymbol } from "@/components/brand/logo";
import type { Dictionary } from "@/lib/i18n/dictionaries/pt";

export function SiteFooter({ t }: { t: Dictionary }) {
  const year = new Date().getFullYear();
  return (
    <footer className="bg-graphite text-white/70">
      <div className="container grid grid-cols-3 gap-x-4 gap-y-10 py-12 md:grid-cols-[1.4fr_1fr_1fr_1fr] md:gap-10 md:py-14">
        <div className="col-span-3 flex flex-col items-center text-center md:col-span-1 md:items-start md:text-left">
          <LogoSymbol className="h-14 md:h-16" />
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-white/50 md:mt-4">{t.footer.tagline}</p>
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
            <li><Link href="/termos" className="inline-block py-1.5 hover:text-white">{t.footer.terms}</Link></li>
            <li><Link href="/privacidade" className="inline-block py-1.5 hover:text-white">{t.footer.privacy}</Link></li>
            <li><Link href="/contato" className="inline-block py-1.5 hover:text-white">{t.footer.contact}</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/[0.06]">
        <div className="container flex flex-col items-center gap-1.5 py-6 text-center text-xs text-white/60 sm:flex-row sm:justify-between sm:text-left">
          <span>© {year} TORQ AI. {t.footer.rights}</span>
          <a href="https://araujotechsistemas.com" target="_blank" rel="noopener noreferrer" className="tap hover:text-white/70">
            {t.footer.developedBy} <span className="font-medium text-white/60">Araújo Tech</span>
          </a>
        </div>
      </div>
    </footer>
  );
}
