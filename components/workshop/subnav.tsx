"use client";

import Link from "@/components/app/app-link";
import { usePathname } from "next/navigation";
import clsx from "clsx";

export function WorkshopNav({ items }: { items: { href: string; label: string }[] }) {
  const pathname = usePathname();
  const active = (href: string) => (href === "/oficina" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));
  return (
    <nav aria-label="Oficina" className="-mx-4 overflow-x-auto border-b border-mist-200 px-4 sm:mx-0 sm:px-0">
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
  );
}
