"use client";

import Link from "@/components/app/app-link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { BarChart3, CalendarDays, ClipboardList, LayoutDashboard, Settings, Users, type LucideIcon } from "lucide-react";

const ICONS: Record<string, LucideIcon> = { home: LayoutDashboard, clients: Users, orders: ClipboardList, agenda: CalendarDays, reports: BarChart3, settings: Settings };

/**
 * Menu da oficina. No celular: grade de botões com ícone (3 por linha), tudo visível sem rolar para o lado.
 * No computador: abas.
 */
export function WorkshopNav({ items }: { items: { href: string; label: string; short?: string; icon?: string }[] }) {
  const pathname = usePathname();
  const active = (href: string) => (href === "/oficina" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));

  return (
    <nav aria-label="Oficina" data-testid="workshop-nav">
      {/* Celular */}
      <ul className="grid grid-cols-3 gap-2 sm:hidden">
        {items.map((i) => {
          const Icon = ICONS[i.icon ?? ""] ?? LayoutDashboard;
          const on = active(i.href);
          return (
            <li key={i.href}>
              <Link
                href={i.href}
                aria-current={on ? "page" : undefined}
                className={clsx(
                  "flex min-h-[64px] flex-col items-center justify-center gap-1.5 rounded-xl border px-1 py-2.5 text-center text-[12.5px] font-semibold leading-tight transition-colors",
                  on ? "border-brand bg-brand text-white shadow-card" : "border-mist-200 bg-white text-graphite active:bg-mist",
                )}
              >
                <Icon className={clsx("h-5 w-5", on ? "text-white" : "text-brand")} strokeWidth={1.75} aria-hidden="true" />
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
