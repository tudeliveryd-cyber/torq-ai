import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { absolute: "Agenda de visitas · Araújo Tech Sistemas" },
  description: "Sus visitas del día, las presentaciones de cada sistema y el registro de cada venta.",
  openGraph: {
    title: "Agenda de visitas · Araújo Tech Sistemas",
    description: "Sus visitas del día, las presentaciones de cada sistema y el registro de cada venta.",
    siteName: "Araújo Tech Sistemas",
    locale: "es_PY",
    type: "website",
  },
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function RepLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-mist">
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#0B0414] px-4 pb-3 pt-[max(12px,env(safe-area-inset-top))] text-white">
        <div className="mx-auto flex max-w-2xl items-center justify-between">
          <a href="https://araujotechsistemas.com" className="block" data-testid="rep-araujo">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#FFC21A]">Araújo Tech</p>
            <p className="text-[15px] font-semibold">Agenda de visitas</p>
          </a>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 pb-16 pt-4">{children}</main>
    </div>
  );
}
