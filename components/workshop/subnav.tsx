"use client";

import Link from "@/components/app/app-link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { BarChart3, CalendarDays, ClipboardList, LayoutDashboard, Settings, Users, type LucideIcon } from "lucide-react";

const ICONS: Record<string, LucideIcon> = { home: LayoutDashboard, clients: Users, orders: ClipboardList, agenda: CalendarDays, reports: BarChart3, settings: Settings };

/**
 * Menu da oficina. No celular: controle segmentado (3 por linha), tudo visível sem rolar para o lado.
 * No computador: abas.
 */
export function WorkshopNav({ items }: { items: { href: string; label: string; short?: string; icon?: string }[] }) {
  const pathname = usePathname();
  const active = (href: string) => (href === "/oficina" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));

  return (
    <nav aria-label="Oficina" data-testid="workshop-nav">
      {/* Celular: controle segmentado em duas linhas, como nos apps nativos (sem rolar para o lado) */}
      <ul className="grid grid-cols-3 gap-1 rounded-xl bg-mist-200/70 p-1 sm:hidden">
        {items.map((i) => {
          const on = active(i.href);
          return (
            <li key={i.href}>
              <Link
                href={i.href}
                aria-current={on ? "page" : undefined}
                className={clsx(
                  "flex min-h-[44px] items-center justify-center rounded-lg px-1 text-center text-[13px] font-semibold leading-tight transition-colors",
                  on ? "bg-white text-graphite shadow-[0_1px_3px_rgba(16,24,40,.12)]" : "text-graphite-600 active:bg-white/60",
                )}
              >
                {i.short ?? i.label}
              </Link>
            </li>
          );
        })}
      </ul>
      {/* Computador */}
      <ul className="hidden gap-6 border-b border-mist-200 sm:flex">
        {items.map((i) => {
          const Icon = ICONS[i.icon ?? ""] ?? LayoutDashboard;
          const on = active(i.href);
          return (
            <li key={i.href}>
              <Link
                href={i.href}
                aria-current={on ? "page" : undefined}
                className={clsx(
                  "-mb-px flex items-center gap-2 border-b-2 py-3 text-sm font-medium transition-colors",
                  on ? "border-brand text-graphite" : "border-transparent text-graphite-500 hover:text-graphite",
                )}
              >
                <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                {i.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
