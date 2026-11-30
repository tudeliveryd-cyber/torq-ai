"use client";

import clsx from "clsx";
import { usePathname } from "next/navigation";
import Link from "@/components/app/app-link";

const ITEMS = [
  ["/admin/comercial", "Agenda"],
  ["/admin/comercial/retornos", "Retornos"],
  ["/admin/comercial/vendedores", "Vendedores"],
  ["/admin/comercial/sistemas", "Sistemas"],
] as const;

/** Abas do módulo comercial. */
export function SalesNav({ pending }: { pending: number }) {
  const path = usePathname();
  const active = (h: string) => (h === "/admin/comercial" ? path === h || path.startsWith("/admin/comercial/visita") : path.startsWith(h));
  return (
    <nav className="grid grid-cols-2 gap-1 rounded-xl bg-mist-200/70 p-1 sm:inline-grid sm:grid-cols-4" aria-label="Comercial">
      {ITEMS.map(([h, l]) => (
        <Link key={h} href={h} className={clsx("flex min-h-[42px] items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold", active(h) ? "bg-white text-graphite shadow-[0_1px_2px_rgba(16,24,40,.08)]" : "text-graphite-600")}>
          {l}
          {h.endsWith("retornos") && pending > 0 && <span className="rounded-full bg-accent px-1.5 text-xs font-semibold text-graphite">{pending}</span>}
        </Link>
      ))}
    </nav>
  );
}
