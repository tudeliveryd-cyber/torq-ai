import type { ReactNode } from "react";
import { LogoV2 } from "@/components/brand/logo-v2";

/** Cartão das telas de entrar, cadastro e senha, sobre o fundo escuro da identidade v2. */
export function AuthCard({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <section className="relative overflow-hidden bg-[#0B0414] bg-[radial-gradient(90%_55%_at_50%_0%,rgba(138,18,214,.38)_0%,transparent_65%)]">
      <div className="container flex min-h-[calc(100vh-4rem)] items-center py-10 sm:py-14">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-6 flex justify-center">
            <LogoV2 size="footer" />
          </div>
          <div className="rounded-2xl border border-white/10 bg-white p-7 shadow-[0_20px_60px_rgba(0,0,0,.45)] sm:p-9">
            <h1 className="h-display text-[26px] leading-tight">{title}</h1>
            {subtitle && <p className="mt-2 text-[15px] text-graphite-600">{subtitle}</p>}
            <div className="mt-7">{children}</div>
            {footer && <div className="mt-7 border-t border-mist-200 pt-5 text-center text-sm text-graphite-600">{footer}</div>}
          </div>
        </div>
      </div>
    </section>
  );
}
