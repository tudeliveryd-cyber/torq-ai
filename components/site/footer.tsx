import Link from "next/link";
import { LogoBadge } from "@/components/brand/logo";
import type { Dictionary } from "@/lib/i18n/dictionaries/pt";

export function SiteFooter({ t }: { t: Dictionary }) {
  const year = new Date().getFullYear();
  return (
    <footer className="bg-graphite text-white/70">
      <div className="container grid gap-10 py-14 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <LogoBadge tone="dark" className="max-w-[168px]" sizes="168px" />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-white/50">{t.footer.tagline}</p>
        </div>
        <div>
          <h3 className="eyebrow mb-4 text-white/40">{t.footer.product}</h3>
          <ul className="space-y-2.5 text-sm">
            <li><Link href="/#assistente" className="hover:text-white">{t.nav.assistant}</Link></li>
            <li><Link href="/#funcionalidades" className="hover:text-white">{t.nav.features}</Link></li>
            <li><Link href="/#planos" className="hover:text-white">{t.nav.pricing}</Link></li>
          </ul>
        </div>
        <div>
          <h3 className="eyebrow mb-4 text-white/40">{t.footer.company}</h3>
          <ul className="space-y-2.5 text-sm">
            <li><Link href="/#motoristas" className="hover:text-white">{t.nav.drivers}</Link></li>
            <li><Link href="/#oficinas" className="hover:text-white">{t.nav.workshops}</Link></li>
          </ul>
        </div>
        <div>
          <h3 className="eyebrow mb-4 text-white/40">{t.footer.legal}</h3>
          <ul className="space-y-2.5 text-sm">
            <li><Link href="/termos" className="hover:text-white">{t.footer.terms}</Link></li>
            <li><Link href="/privacidade" className="hover:text-white">{t.footer.privacy}</Link></li>
            <li><Link href="/contato" className="hover:text-white">{t.footer.contact}</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/[0.06]">
        <div className="container flex flex-col gap-2 py-6 text-xs text-white/40 sm:flex-row sm:items-center sm:justify-between">
          <span>© {year} TORQ AI. {t.footer.rights}</span>
          <a href="https://araujotechsistemas.com" target="_blank" rel="noopener noreferrer" className="hover:text-white/70">
            {t.footer.developedBy} <span className="font-medium text-white/60">Araújo Tech</span>
          </a>
        </div>
      </div>
    </footer>
  );
}
