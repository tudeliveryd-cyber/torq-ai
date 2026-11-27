import type { ReactNode } from "react";
import { LogoBadge } from "@/components/brand/logo";

export function AuthCard({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <section className="bg-mist">
      <div className="container flex min-h-[calc(100vh-4rem)] items-center py-12 sm:py-16">
        <div className="mx-auto w-full max-w-md">
          <LogoBadge tone="light" priority className="mx-auto mb-6 max-w-[132px] sm:mb-8 sm:max-w-[164px]" sizes="(min-width: 640px) 164px, 132px" />
          <div className="rounded-xl border border-mist-200 bg-white p-7 shadow-card sm:p-9">
            <h1 className="h-display text-[26px] leading-tight">{title}</h1>
            {subtitle && <p className="mt-2 text-[15px] text-graphite-600">{subtitle}</p>}
            <div className="mt-7">{children}</div>
          </div>
          {footer && <div className="mt-6 text-center text-sm text-graphite-600">{footer}</div>}
        </div>
      </div>
    </section>
  );
}
