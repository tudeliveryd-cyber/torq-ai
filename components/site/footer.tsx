import Link from "next/link";
import { LogoBadge } from "@/components/brand/logo";
import type { Dictionary } from "@/lib/i18n/dictionaries/pt";

export function SiteFooter({ t }: { t: Dictionary }) {
  const year = new Date().getFullYear();
  return (
    <footer className="bg-graphite text-white/70">
      <div className="container grid grid-cols-3 gap-x-4 gap-y-10 py-12 md:grid-cols-[1.4fr_1fr_1fr_1fr] md:gap-10 md:py-14">
        <div className="col-span-3 flex flex-col items-center text-center md:col-span-1 md:items-start md:text-left">
          <LogoBadge tone="dark" className="max-w-[120px] md:max-w-[168px]" sizes="168px" />
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-white/50 md:mt-4">{t.footer.tagline}</p>
        </div>
        <div>
          <h3 className="eyebrow mb-3 text-[10px] text-white/40 md:mb-4 md:text-[11px]">{t.footer.product}</h3>
          <ul className="space-y-2.5 text-[13px] md:text-sm">
            <li><Link href="/#assistente" className="hover:text-white">{t.nav.assistant}</Link></li>
            <li><Link href="/#funcionalidades" className="hover:text-white">{t.nav.features}</Link></li>
            <li><Link href="/#planos" className="hover:text-white">{t.nav.pricing}</Link></li>
          </ul>
        </div>
        <div>
          <h3 className="eyebrow mb-3 text-[10px] text-white/40 md:mb-4 md:text-[11px]">{t.footer.company}</h3>
          <ul className="space-y-2.5 text-[13px] md:text-sm">
            <li><Link href="/#mecanicos" className="hover:text-white">{t.nav.drivers}</Link></li>
            <li><Link href="/#oficinas" className="hover:text-white">{t.nav.workshops}</Link></li>
          </ul>
        </div>
        <div>
          <h3 className="eyebrow mb-3 text-[10px] text-white/40 md:mb-4 md:text-[11px]">{t.footer.legal}</h3>
          <ul className="space-y-2.5 text-[13px] md:text-sm">
            <li><Link href="/termos" className="hover:text-white">{t.footer.terms}</Link></li>
            <li><Link href="/privacidade" className="hover:text-white">{t.footer.privacy}</Link></li>
            <li><Link href="/contato" className="hover:text-white">{t.footer.contact}</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/[0.06]">
        <div className="container flex flex-col items-center gap-1.5 py-6 text-center text-xs text-white/40 sm:flex-row sm:justify-between sm:text-left">
          <span>© {year} TORQ AI. {t.footer.rights}</span>
          <a href="https://araujotechsistemas.com" target="_blank" rel="noopener noreferrer" className="hover:text-white/70">
            {t.footer.developedBy} <span className="font-medium text-white/60">Araújo Tech</span>
          </a>
        </div>
      </div>
    </footer>
  );
}
