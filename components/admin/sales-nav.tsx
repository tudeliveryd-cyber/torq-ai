"use client";

import clsx from "clsx";
import { usePathname } from "next/navigation";
import Link from "@/components/app/app-link";

/** Abas do módulo comercial. "Equipe" só aparece para o administrador. */
export function SalesNav({ pending, late = 0, mine = 0, admin }: { pending: number; late?: number; mine?: number; admin?: boolean }) {
  const path = usePathname();
  const items: [string, string, number][] = [
    ["/comercial/resumo", "Resumo", 0],
    ["/comercial/minha", "Minha agenda", mine],
    ["/comercial/funil", "Funil", 0],
    ["/comercial", "Agenda", 0],
    ["/comercial/relatorio", "Relatório", 0],
    ["/comercial/retornos", "Retornos", pending],
    ["/comercial/clientes", "Clientes", late],
    ["/comercial/personalizados", "Personalizados", 0],
    ["/comercial/vendedores", "Vendedores", 0],
    ["/comercial/sistemas", "Sistemas", 0],
    ...(admin ? ([["/comercial/equipe", "Equipe", 0]] as [string, string, number][]) : []),
  ];
  const active = (h: string) => (h === "/comercial" ? path === h || path.startsWith("/comercial/visita") || path.startsWith("/comercial/excluidas") : h === "/comercial/funil" ? path.startsWith(h) || path.startsWith("/comercial/negocio") : path.startsWith(h));
  return (
    <nav className="flex flex-wrap justify-center gap-1.5 sm:inline-flex sm:gap-1 sm:rounded-xl sm:bg-mist-200/70 sm:p-1" aria-label="Comercial">
      {items.map(([h, l, n]) => (
        <Link key={h} href={h} className={clsx("flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-3 text-[14px] font-semibold", active(h) ? "bg-graphite text-white sm:bg-white sm:text-graphite sm:shadow-[0_1px_2px_rgba(16,24,40,.08)]" : "bg-white text-graphite-600 sm:bg-transparent")}>
          {l}
          {n > 0 && <span className={clsx("rounded-full px-1.5 text-xs font-semibold", h.endsWith("clientes") || h.endsWith("minha") ? "bg-red-600 text-white" : "bg-accent text-graphite")}>{n}</span>}
        </Link>
      ))}
    </nav>
  );
}
