"use client";

import clsx from "clsx";
import { useRouter } from "next/navigation";

/** Troca o idioma do link do vendedor (fica lembrado no celular por 1 ano). */
export function RepLangSwitch({ lang, cookie = "v_lang", testId = "rep-lang" }: { lang: "es" | "pt"; cookie?: string; testId?: string }) {
  const router = useRouter();
  const pick = (l: "es" | "pt") => {
    document.cookie = `${cookie}=${l}; path=/; max-age=31536000; samesite=lax`;
    const u = new URL(window.location.href);
    if (u.searchParams.has("lang")) {
      u.searchParams.delete("lang");
      router.replace(u.pathname + u.search);
    } else router.refresh();
  };
  return (
    <div className="flex rounded-lg border border-white/20 p-0.5 text-[12px] font-semibold" role="group" aria-label="Idioma" data-testid={testId}>
      {(["es", "pt"] as const).map((l) => (
        <button key={l} type="button" onClick={() => pick(l)} aria-pressed={lang === l} className={clsx("h-8 min-w-[38px] rounded-md px-2", lang === l ? "bg-white text-[#0B0414]" : "text-white/70")} data-testid={`${testId}-${l}`}>
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
