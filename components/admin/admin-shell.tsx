"use client";

import Link from "@/components/app/app-link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import clsx from "clsx";
import {
  ArrowUpRight,
  BarChart3,
  CreditCard,
  FileWarning,
  Layers,
  LifeBuoy,
  Menu,
  Receipt,
  Settings,
  Users,
  X,
} from "lucide-react";
import { Logo } from "@/components/brand/logo";

const items = [
  { href: "/admin", label: "Visão geral", Icon: BarChart3, exact: true },
  { href: "/admin/usuarios", label: "Usuários", Icon: Users },
  { href: "/admin/assinaturas", label: "Assinaturas", Icon: CreditCard },
  { href: "/admin/cobrancas", label: "Cobranças", Icon: Receipt },
  { href: "/admin/planos", label: "Planos", Icon: Layers },
  { href: "/admin/suporte", label: "Suporte", Icon: LifeBuoy },
  { href: "/admin/registros", label: "Registros", Icon: FileWarning },
  { href: "/admin/configuracoes", label: "Configurações", Icon: Settings },
];

export function AdminShell({ email, children }: { email: string; children: ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const active = (href: string, exact?: boolean) => (exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));

  const nav = (
    <nav className="space-y-1 p-3" aria-label="Administração">
      {items.map(({ href, label, Icon, exact }) => (
        <Link
          key={href}
          href={href}
          onClick={() => setOpen(false)}
          aria-current={active(href, exact) ? "page" : undefined}
          className={clsx(
            "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors",
            active(href, exact) ? "bg-white/[0.08] text-white" : "text-white/60 hover:bg-white/[0.04] hover:text-white",
          )}
        >
          <Icon className={clsx("h-[18px] w-[18px]", active(href, exact) && "text-brand")} strokeWidth={1.75} aria-hidden="true" />
          {label}
        </Link>
      ))}
    </nav>
  );

  return (
    <div className="min-h-dvh bg-mist">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-graphite text-white lg:flex">
        <div className="relative flex h-[76px] items-center gap-2.5 px-5">
          <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-brand/70 to-transparent" />
          <Logo tone="light" size="sidebarAdmin" />
          <span className="eyebrow rounded bg-brand px-1.5 py-0.5 text-[10px] text-white shrink-0">Admin</span>
        </div>
        <div className="flex-1 overflow-y-auto">{nav}</div>
        <div className="border-t border-white/[0.06] p-3 text-sm">
          <Link href="/painel" className="flex items-center gap-3 rounded-lg px-3 py-2 text-white/50 hover:text-white">
            <ArrowUpRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            Voltar ao aplicativo
          </Link>
          <p className="truncate px-3 pt-2 text-xs text-white/60">{email}</p>
        </div>
      </aside>

      <header className="sticky top-0 z-30 flex h-14 items-center justify-between bg-graphite px-4 text-white lg:hidden">
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-brand/70 to-transparent" />
        <span className="flex items-center gap-2">
          <Logo tone="light" compact />
          <span className="eyebrow rounded bg-brand px-1.5 py-0.5 text-[10px]">Admin</span>
        </span>
        <button type="button" onClick={() => setOpen((v) => !v)} className="rounded-md p-2" aria-label="Menu" aria-expanded={open}>
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </header>
      {open && (
        <div className="fixed inset-x-0 bottom-0 top-14 z-40 overflow-y-auto bg-graphite text-white lg:hidden">
          {nav}
          <Link href="/painel" className="mx-6 mt-4 block text-sm text-white/60">Voltar ao aplicativo</Link>
        </div>
      )}

      <main className="lg:pl-64">{children}</main>
    </div>
  );
}
