"use client";

import Link from "@/components/app/app-link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import clsx from "clsx";
import {
  ArrowLeft,
  ArrowUpRight,
  Clock3,
  Hourglass,
  MonitorPlay,
  UserCheck,
  BarChart3,
  BookOpen,
  Briefcase,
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
import { LogoV2 } from "@/components/brand/logo-v2";

const items = [
  { href: "/admin", label: "Visão geral", Icon: BarChart3, exact: true },
  { href: "/admin/usuarios", label: "Usuários", Icon: Users, exclude: "/admin/usuarios/pendentes" },
  { href: "/admin/usuarios/pendentes", label: "Pendentes", Icon: Clock3 },
  { href: "/admin/testes", label: "Testes", Icon: Hourglass },
  { href: "/admin/acompanhamento", label: "Acompanhamento", Icon: UserCheck },
  { href: "/admin/demonstracao", label: "Demonstração", Icon: MonitorPlay },
  { href: "/comercial/funil", label: "Comercial", Icon: Briefcase },
  { href: "/admin/assinaturas", label: "Assinaturas", Icon: CreditCard },
  { href: "/admin/cobrancas", label: "Cobranças", Icon: Receipt },
  { href: "/admin/planos", label: "Planos", Icon: Layers },
  { href: "/admin/suporte", label: "Suporte", Icon: LifeBuoy },
  { href: "/admin/boas-vindas", label: "Boas-vindas", Icon: BookOpen },
  { href: "/admin/registros", label: "Registros", Icon: FileWarning },
  { href: "/admin/configuracoes", label: "Configurações", Icon: Settings },
];

export interface AdminAlerts {
  /** Cobranças aguardando confirmação de pagamento */
  payments: number;
  /** Pedidos de assinatura novos */
  requests: number;
  /** Chamados de suporte abertos */
  tickets: number;
  /** Cadastros dos últimos 7 dias ainda sem plano. */
  signups?: number;
  /** Testes que terminam em até 3 dias. */
  trials?: number;
  /** Cadastros pendentes (Novo cliente salvo para terminar depois). */
  drafts?: number;
}

export function AdminShell({ email, children, alerts }: { email: string; children: ReactNode; alerts?: AdminAlerts }) {
  const badge: Record<string, number> = { "/admin/cobrancas": alerts?.payments ?? 0, "/admin/suporte": alerts?.tickets ?? 0, "/admin/usuarios": alerts?.signups ?? 0, "/admin/testes": alerts?.trials ?? 0, "/admin/usuarios/pendentes": alerts?.drafts ?? 0 };
  const total = (alerts?.payments ?? 0) + (alerts?.tickets ?? 0) + (alerts?.signups ?? 0) + (alerts?.trials ?? 0);
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const active = (href: string, exact?: boolean, exclude?: string) =>
    exact ? pathname === href : (pathname === href || pathname.startsWith(`${href}/`)) && !(exclude && pathname.startsWith(exclude));

  const nav = (
    <nav className="space-y-1 p-3" aria-label="Administração">
      {items.map(({ href, label, Icon, exact, exclude }: { href: string; label: string; Icon: typeof Users; exact?: boolean; exclude?: string }) => (
        <Link
          key={href}
          href={href}
          onClick={() => setOpen(false)}
          aria-current={active(href, exact, exclude) ? "page" : undefined}
          className={clsx(
            "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors",
            active(href, exact, exclude) ? "bg-white/[0.08] text-white" : "text-white/60 hover:bg-white/[0.04] hover:text-white",
          )}
        >
          <Icon className={clsx("h-[18px] w-[18px]", active(href, exact, exclude) && "text-brand")} strokeWidth={1.75} aria-hidden="true" />
          {label}
          {badge[href] > 0 && (
            <span className="ml-auto rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-graphite" data-testid={`admin-badge-${href.split("/").pop()}`} aria-label={`${badge[href]} pendente(s)`}>
              {badge[href]}
            </span>
          )}
        </Link>
      ))}
    </nav>
  );
  const banner =
    alerts && (alerts.payments > 0 || alerts.tickets > 0 || (alerts.signups ?? 0) > 0 || (alerts.trials ?? 0) > 0) ? (
      <div className="border-b border-accent/40 bg-accent/15 px-4 py-2.5 text-sm text-graphite sm:px-6" role="status" data-testid="admin-alert">
        <span className="font-semibold">Atenção:</span>{" "}
        {[
          alerts.payments > 0 && (
            <Link key="p" href="/admin/cobrancas?status=pending" className="underline">
              {alerts.payments} cobrança(s) aguardando confirmação{alerts.requests > 0 ? ` (${alerts.requests} pedido(s) novo(s))` : ""}
            </Link>
          ),
          alerts.tickets > 0 && (
            <Link key="t" href="/admin/suporte?status=open" className="underline">
              {alerts.tickets} chamado(s) de suporte aberto(s)
            </Link>
          ),
          (alerts.signups ?? 0) > 0 && (
            <Link key="s" href="/admin/usuarios" className="underline" data-testid="admin-alert-signups">
              {alerts.signups} cadastro(s) novo(s) sem plano
            </Link>
          ),
          (alerts.trials ?? 0) > 0 && (
            <Link key="tr" href="/admin/testes?f=vencendo" className="underline" data-testid="admin-alert-trials">
              {alerts.trials === 1 ? "1 teste termina" : `${alerts.trials} testes terminam`} em até 3 dias
            </Link>
          ),
        ]
          .filter(Boolean)
          .reduce<ReactNode[]>((acc, el, i) => (i ? [...acc, " · ", el] : [el]), [])}
      </div>
    ) : null;

  return (
    <div className="min-h-dvh bg-mist">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-[#0B0414] text-white lg:flex">
        <div className="relative flex h-[76px] items-center gap-2.5 px-5">
          <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-white/10" />
          <LogoV2 size="compact" />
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

      <header className="sticky top-0 z-30 flex h-14 items-center justify-between bg-[#0B0414] px-4 text-white lg:hidden">
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-white/10" />
        <span className="flex items-center gap-2">
          <LogoV2 size="compact" />
          <span className="eyebrow rounded bg-brand px-1.5 py-0.5 text-[10px]">Admin</span>
        </span>
        <span className="flex items-center gap-1">
        <Link href="/painel" className="inline-flex h-9 items-center gap-1 whitespace-nowrap rounded-lg border border-white/15 px-2.5 text-[13px] font-medium text-white/90" aria-label="Voltar ao aplicativo" data-testid="admin-back-app">
          <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          App
        </Link>
        <button type="button" onClick={() => setOpen((v) => !v)} className="relative rounded-md p-2" aria-label={total ? `Menu (${total} pendente(s))` : "Menu"} aria-expanded={open}>
          {total > 0 && <span className="absolute right-0.5 top-0.5 h-2.5 w-2.5 rounded-full bg-accent ring-2 ring-[#0B0414]" aria-hidden="true" />}
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
        </span>
      </header>
      {open && (
        <div className="fixed inset-x-0 bottom-0 top-14 z-40 overflow-y-auto bg-graphite text-white lg:hidden">
          {nav}
          <div className="border-t border-white/10 p-3">
            <Link href="/painel" className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-white/80 hover:bg-white/[0.04]">
              <ArrowLeft className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
              Voltar ao aplicativo
            </Link>
          </div>
        </div>
      )}

      <main className="min-w-0 overflow-x-clip lg:pl-64">
        {banner}
        {children}
      </main>
    </div>
  );
}
