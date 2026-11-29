"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { LogoV2 } from "@/components/brand/logo-v2";
import { ButtonLink } from "@/components/ui/button";
import { LocaleSwitch } from "./locale-switch";
import type { Dictionary } from "@/lib/i18n/dictionaries/pt";
import type { Locale } from "@/lib/i18n/config";
import { sitePaths } from "@/lib/paths";

export function SiteHeader({ t, locale, dashboardLabel }: { t: Dictionary["nav"]; locale: Locale; dashboardLabel?: string }) {
  const paths = sitePaths(locale);
  const [open, setOpen] = useState(false);

  const links = [
    { href: "/#especialidades", label: t.specialties },
    { href: "/#funcionalidades", label: t.features },
    { href: "/#mecanicos", label: t.drivers },
    { href: "/#oficinas", label: t.workshops },
    { href: "/#planos", label: t.pricing },
  ];

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <>
    <header className="sticky top-0 z-50 bg-[#0B0414]">
      <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-brand/70 to-transparent" />
      <div className="container flex h-16 items-center justify-between gap-6 lg:h-[72px]">
        <Link href="/" aria-label="TORQ AI" className="shrink-0" onClick={() => setOpen(false)}>
          <LogoV2 priority />
        </Link>

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Principal">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="rounded-md px-3 py-2 text-sm text-white/70 transition-colors hover:text-white">
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-3 lg:flex">
          <LocaleSwitch locale={locale} label={t.language} tone="light" />
          {dashboardLabel ? (
            <ButtonLink href="/painel" size="sm">
              {dashboardLabel}
            </ButtonLink>
          ) : (
            <>
              <Link href={paths.login} className="px-2 text-sm text-white/80 hover:text-white">
                {t.login}
              </Link>
              <ButtonLink href={paths.signup} size="sm">
                {t.start}
              </ButtonLink>
            </>
          )}
        </div>

        <button
          type="button"
          className="-mr-2 inline-flex h-10 w-10 items-center justify-center rounded-md text-white lg:hidden"
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={open ? t.close : t.menu}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X className="h-5 w-5" strokeWidth={1.75} /> : <Menu className="h-5 w-5" strokeWidth={1.75} />}
        </button>
      </div>
    </header>

      {open && (
        <div id="mobile-nav" className="fixed inset-x-0 bottom-0 top-16 z-40 overflow-y-auto bg-graphite lg:hidden">
          <nav className="container flex flex-col py-4" aria-label="Principal">
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                className="border-b border-white/[0.06] py-4 text-lg text-white/90"
              >
                {l.label}
              </Link>
            ))}
            <div className="mt-6 flex items-center justify-between">
              <span className="eyebrow text-white/60">{t.language}</span>
              <LocaleSwitch locale={locale} label={t.language} tone="light" />
            </div>
            <div className="mt-8 grid gap-3">
              {dashboardLabel ? (
                <ButtonLink href="/painel" size="lg" onClick={() => setOpen(false)}>
                  {dashboardLabel}
                </ButtonLink>
              ) : (
                <>
                  <ButtonLink href={paths.signup} size="lg" onClick={() => setOpen(false)}>
                    {t.start}
                  </ButtonLink>
                  <ButtonLink href={paths.login} size="lg" variant="outline-light" onClick={() => setOpen(false)}>
                    {t.login}
                  </ButtonLink>
                </>
              )}
            </div>
          </nav>
        </div>
      )}
    </>
  );
}
