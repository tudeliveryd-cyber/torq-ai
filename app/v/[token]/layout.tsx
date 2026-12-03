import type { Metadata } from "next";
import Image from "next/image";
import araujoLogo from "@/public/brand/araujo-tech-logo-branco.png";
import { repLang } from "@/lib/rep-lang";
import { RepLangSwitch } from "@/components/sales/lang-switch";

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
  // Ícone e nome da Araújo Tech ao salvar na tela de início (não o do TORQ AI)
  applicationName: "Agenda Araújo Tech",
  appleWebApp: { capable: true, title: "Agenda Araújo", statusBarStyle: "black-translucent" },
  manifest: "/icons/araujo/agenda.webmanifest",
  icons: { icon: "/icons/araujo/icon-192.png", apple: "/icons/araujo/apple-touch-icon.png" },
};

export default async function RepLayout({ children }: { children: React.ReactNode }) {
  const lang = await repLang();
  return (
    <div className="min-h-dvh bg-mist">
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#0B0414] px-4 pb-3 pt-[max(12px,env(safe-area-inset-top))] text-white">
        <div className="mx-auto flex max-w-2xl items-center justify-between">
          <a href="https://araujotechsistemas.com" className="block shrink-0" data-testid="rep-araujo" aria-label="Araújo Tech Sistemas">
            <Image src={araujoLogo} alt="Araújo Tech Sistemas" priority sizes="160px" className="h-9 w-auto select-none" draggable={false} />
          </a>
          <div className="flex items-center gap-2.5">
            <p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-[#FFC21A]">Agenda</p>
            <RepLangSwitch lang={lang} />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 pb-16 pt-4">{children}</main>
    </div>
  );
}
