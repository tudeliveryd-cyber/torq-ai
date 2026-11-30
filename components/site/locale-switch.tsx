"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import clsx from "clsx";
import { setLocale } from "@/app/actions/locale";
import { locales, type Locale } from "@/lib/i18n/config";

export function LocaleSwitch({ locale, label, tone = "dark" }: { locale: Locale; label: string; tone?: "dark" | "light" }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function change(next: Locale) {
    if (next === locale) return;
    startTransition(async () => {
      await setLocale(next);
      router.refresh();
    });
  }

  return (
    <div
      role="group"
      aria-label={label}
      className={clsx(
        "inline-flex rounded-md p-0.5 tabular-nums text-[11px] font-medium",
        tone === "light" ? "bg-white/10" : "bg-mist",
        pending && "opacity-60",
      )}
    >
      {locales.map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => change(l)}
          aria-pressed={l === locale}
          className={clsx(
            "min-h-[36px] min-w-[40px] rounded px-2.5 py-1.5 uppercase tracking-wider transition-colors",
            l === locale
              ? tone === "light"
                ? "bg-white text-graphite"
                : "bg-white text-graphite shadow-sm"
              : tone === "light"
                ? "text-white/60 hover:text-white"
                : "text-graphite-500 hover:text-graphite",
          )}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
