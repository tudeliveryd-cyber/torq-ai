import type { ReactNode } from "react";
import { LogoV2 } from "@/components/brand/logo-v2";

/** Tela simples para página não encontrada e erros inesperados. */
export function ErrorScreen({ code, title, text, children, showLogo = true }: { code: string; title: string; text: string; children?: ReactNode; showLogo?: boolean }) {
  // Página inteira (com logo): é a região principal. Dentro do sistema, a região principal já existe.
  const Wrapper = showLogo ? "main" : "div";
  return (
    <Wrapper className={`flex ${showLogo ? "min-h-dvh" : "min-h-[60vh]"} items-center justify-center ${showLogo ? "bg-[#0B0414] bg-[radial-gradient(90%_55%_at_50%_0%,rgba(138,18,214,.16)_0%,transparent_65%)]" : "bg-mist"} px-4 py-16`}>
      <div className="w-full max-w-md rounded-xl border border-mist-200 bg-white p-8 text-center sm:p-10">
        {showLogo && (
          <div className="mx-auto mb-6 flex w-fit items-center rounded-xl bg-[#0B0414] px-5 py-3">
            <LogoV2 size="sidebar" />
          </div>
        )}
        <p className="eyebrow text-[11px] text-brand">{code}</p>
        <h1 className="h-display mt-2 text-2xl">{title}</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-graphite-600">{text}</p>
        {children && <div className="mt-8 flex flex-col justify-center gap-2 sm:flex-row">{children}</div>}
      </div>
    </Wrapper>
  );
}
