"use client";

import Link from "@/components/app/app-link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { Car, LayoutDashboard, LogOut, MessageSquareText, UserRound, ArrowUpRight, Wrench, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { signOut } from "@/app/actions/auth";
import type { Dictionary } from "@/lib/i18n/dictionaries/pt";

export function AppShell({
  t,
  userName,
  userEmail,
  showWorkshop = false,
  showAdmin = false,
  heavy = false,
  children,
}: {
  t: Dictionary["app"]["nav"];
  userName: string;
  userEmail: string;
  showWorkshop?: boolean;
  showAdmin?: boolean;
  /** Conta do segmento de pesados: mostra o logo TORQ AI HEAVY. */
  heavy?: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const items = [
    { href: "/painel", label: t.dashboard, Icon: LayoutDashboard },
    { href: "/assistente", label: t.assistant, Icon: MessageSquareText },
    { href: "/garagem", label: t.garage, Icon: Car },
    ...(showWorkshop ? [{ href: "/oficina", label: t.workshop, Icon: Wrench }] : []),
    { href: "/conta", label: t.account, Icon: UserRound },
  ];
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  const initials = (userName || userEmail).trim().slice(0, 1).toUpperCase();

  return (
    <div className="min-h-dvh bg-mist">
      {/* Barra lateral (computador) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-graphite text-white lg:flex">
        <div className="relative flex h-[76px] items-center px-5">
          <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-brand/70 to-transparent" />
          <Link href="/painel" aria-label="TORQ AI">
            <Logo tone="light" size="sidebar" heavy={heavy} />
          </Link>
        </div>
        <nav className="flex-1 space-y-1 p-3" aria-label="Aplicativo">
          {items.map(({ href, label, Icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={isActive(href) ? "page" : undefined}
              className={clsx(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors",
                isActive(href) ? "bg-white/[0.08] text-white" : "text-white/60 hover:bg-white/[0.04] hover:text-white",
              )}
            >
              <Icon className={clsx("h-[18px] w-[18px]", isActive(href) && "text-brand")} strokeWidth={1.75} aria-hidden="true" />
              {label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-white/[0.06] p-3">
          {showAdmin && (
            <Link href="/admin" className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-white/50 hover:text-white">
              <ShieldCheck className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              {t.admin}
            </Link>
          )}
          <Link href="/" className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-white/50 hover:text-white">
            <ArrowUpRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            {t.site}
          </Link>
          <div className="mt-2 flex items-center gap-3 rounded-lg px-3 py-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-semibold">{initials}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{userName || userEmail}</p>
              {userName && <p className="truncate text-xs text-white/60">{userEmail}</p>}
            </div>
            <form action={signOut}>
              <button type="submit" className="rounded-md p-2.5 text-white/50 hover:bg-white/[0.06] hover:text-white" aria-label={t.logout} title={t.logout}>
                <LogOut className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </form>
          </div>
        </div>
      </aside>

      {/* Barra superior (celular) */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between bg-graphite px-4 lg:hidden">
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-brand/70 to-transparent" />
        <Link href="/painel" aria-label="TORQ AI">
          <Logo tone="light" compact heavy={heavy} />
        </Link>
        <Link href="/conta" aria-label={t.account} className="flex h-8 w-8 items-center justify-center rounded-full bg-brand text-sm font-semibold text-white">
          {initials}
        </Link>
      </header>

      <main className="pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0 lg:pl-64">{children}</main>

      {/* Navegação inferior (celular) */}
      <nav
        className={clsx("fixed inset-x-0 bottom-0 z-30 grid border-t border-mist-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden", items.length > 4 ? "grid-cols-5" : "grid-cols-4")}
        aria-label="Aplicativo"
      >
        {items.map(({ href, label, Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={isActive(href) ? "page" : undefined}
            className={clsx("flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium", isActive(href) ? "text-brand" : "text-graphite-500")}
          >
            <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="h-display text-[26px] leading-tight sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1.5 text-[15px] text-graphite-600">{subtitle}</p>}
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </div>
  );
}
