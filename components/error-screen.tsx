import type { ReactNode } from "react";
import { LogoBadge } from "@/components/brand/logo";

/** Tela simples para página não encontrada e erros inesperados. */
export function ErrorScreen({ code, title, text, children, showLogo = true }: { code: string; title: string; text: string; children?: ReactNode; showLogo?: boolean }) {
  return (
    <main className={`flex ${showLogo ? "min-h-dvh" : "min-h-[60vh]"} items-center justify-center bg-mist px-4 py-16`}>
      <div className="w-full max-w-md rounded-xl border border-mist-200 bg-white p-8 text-center sm:p-10">
        {showLogo && <LogoBadge tone="light" className="mx-auto mb-6 max-w-[132px]" sizes="132px" />}
        <p className="eyebrow text-[11px] text-brand">{code}</p>
        <h1 className="h-display mt-2 text-2xl">{title}</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-graphite-600">{text}</p>
        {children && <div className="mt-8 flex flex-col justify-center gap-2 sm:flex-row">{children}</div>}
      </div>
    </main>
  );
}
