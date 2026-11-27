"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import clsx from "clsx";
import { Plus, X } from "lucide-react";
import { formatRelative } from "@/lib/format";
import type { Locale } from "@/lib/i18n/config";
import type { Dictionary } from "@/lib/i18n/dictionaries/pt";

export interface ConversationItem {
  id: string;
  title: string;
  updatedAt: string;
  vehicle: string | null;
}

const DrawerContext = createContext<() => void>(() => {});
/** Abre o histórico no celular. */
export const useOpenHistory = () => useContext(DrawerContext);

function List({
  t,
  locale,
  items,
  activeId,
  onNavigate,
}: {
  t: Dictionary["app"]["assistant"];
  locale: Locale;
  items: ConversationItem[];
  activeId: string | null;
  onNavigate?: () => void;
}) {
  if (!items.length) return <p className="px-4 py-3 text-sm text-graphite-500">{t.noHistory}</p>;
  return (
    <ul className="space-y-0.5 px-2">
      {items.map((c) => (
        <li key={c.id}>
          <Link
            href={`/assistente/${c.id}`}
            onClick={onNavigate}
            aria-current={activeId === c.id ? "page" : undefined}
            className={clsx(
              "block rounded-lg px-3 py-2.5 transition-colors",
              activeId === c.id ? "bg-mist" : "hover:bg-mist/60",
            )}
          >
            <span className="block truncate text-sm font-medium">{c.title || t.untitled}</span>
            <span className="mt-0.5 block truncate text-xs text-graphite-500" suppressHydrationWarning>
              {formatRelative(c.updatedAt, locale)}
              {c.vehicle ? ` · ${c.vehicle}` : ""}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function AssistantFrame({
  t,
  locale,
  conversations,
  children,
}: {
  t: Dictionary["app"]["assistant"];
  locale: Locale;
  conversations: ConversationItem[];
  children: ReactNode;
}) {
  const pathname = usePathname();
  const activeId = pathname.startsWith("/assistente/") ? pathname.split("/")[2] : null;
  const [open, setOpen] = useState(false);

  useEffect(() => setOpen(false), [pathname]);

  return (
    <DrawerContext.Provider value={() => setOpen(true)}>
      <div className="flex h-[calc(100dvh-3.5rem-4rem-env(safe-area-inset-bottom))] lg:h-dvh">
        <aside className="hidden w-72 shrink-0 flex-col border-r border-mist-200 bg-white lg:flex">
          <div className="flex h-16 items-center justify-between border-b border-mist-200 px-4">
            <h2 className="eyebrow text-graphite-500">{t.history}</h2>
            <Link
              href="/assistente"
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-brand px-2.5 text-xs font-medium text-white hover:bg-brand-dark"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              {t.newChat}
            </Link>
          </div>
          <div className="flex-1 overflow-y-auto py-2">
            <List t={t} locale={locale} items={conversations} activeId={activeId} />
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">{children}</div>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label={t.history}>
          <button type="button" className="absolute inset-0 bg-graphite/50" onClick={() => setOpen(false)} aria-label={t.close} />
          <div className="absolute inset-y-0 left-0 flex w-[85%] max-w-sm flex-col bg-white">
            <div className="flex h-14 items-center justify-between border-b border-mist-200 px-4">
              <h2 className="font-semibold">{t.history}</h2>
              <button type="button" onClick={() => setOpen(false)} className="rounded-md p-2 hover:bg-mist" aria-label={t.close}>
                <X className="h-5 w-5" strokeWidth={1.75} />
              </button>
            </div>
            <div className="border-b border-mist-200 p-3">
              <Link
                href="/assistente"
                onClick={() => setOpen(false)}
                className="flex h-10 items-center justify-center gap-2 rounded-lg bg-brand text-sm font-medium text-white"
              >
                <Plus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                {t.newChat}
              </Link>
            </div>
            <div className="flex-1 overflow-y-auto py-2">
              <List t={t} locale={locale} items={conversations} activeId={activeId} onNavigate={() => setOpen(false)} />
            </div>
          </div>
        </div>
      )}
    </DrawerContext.Provider>
  );
}
