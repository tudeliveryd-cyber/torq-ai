"use client";

import { useEffect, useRef, useState } from "react";
import Link from "@/components/app/app-link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { ChevronLeft, ChevronRight } from "lucide-react";

/** Abas da oficina. No celular rolam para o lado: as bordas mostram uma sombra e uma seta quando há mais abas escondidas. */
export function WorkshopNav({ items }: { items: { href: string; label: string }[] }) {
  const pathname = usePathname();
  const active = (href: string) => (href === "/oficina" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));
  const ref = useRef<HTMLElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setEdges({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
    // A aba ativa aparece sempre na tela (ex.: Configurações, que fica no fim)
    el.querySelector<HTMLElement>("[aria-current=page]")?.scrollIntoView({ block: "nearest", inline: "center" });
    update();
    el.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      el.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [pathname]);

  const nudge = (dir: 1 | -1) => ref.current?.scrollBy({ left: dir * 160, behavior: "smooth" });

  return (
    <div className="relative -mx-4 border-b border-mist-200 sm:mx-0" data-testid="workshop-nav">
      <nav ref={ref} aria-label="Oficina" className="overflow-x-auto px-4 [scrollbar-width:none] sm:px-0 [&::-webkit-scrollbar]:hidden">
        <ul className="flex min-w-max gap-6">
          {items.map((i) => (
            <li key={i.href}>
              <Link
                href={i.href}
                aria-current={active(i.href) ? "page" : undefined}
                className={clsx(
                  "-mb-px block border-b-2 py-3 text-sm font-medium transition-colors",
                  active(i.href) ? "border-brand text-graphite" : "border-transparent text-graphite-500 hover:text-graphite",
                )}
              >
                {i.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {edges.left && (
        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => nudge(-1)}
          className="absolute inset-y-0 left-0 flex w-12 items-center justify-start bg-gradient-to-r from-mist via-mist/90 to-transparent pl-1 text-graphite-600"
          data-testid="workshop-nav-left"
        >
          <ChevronLeft className="h-4 w-4" strokeWidth={2} />
        </button>
      )}
      {edges.right && (
        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => nudge(1)}
          className="absolute inset-y-0 right-0 flex w-12 items-center justify-end bg-gradient-to-l from-mist via-mist/90 to-transparent pr-1 text-graphite-600"
          data-testid="workshop-nav-right"
        >
          <ChevronRight className="h-4 w-4" strokeWidth={2} />
        </button>
      )}
    </div>
  );
}
