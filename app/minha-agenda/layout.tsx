import type { Metadata } from "next";
import { LayoutGrid, LogOut } from "lucide-react";
import Link from "@/components/app/app-link";
import Image from "next/image";
import araujoLogo from "@/public/brand/araujo-tech-logo-branco.png";
import { requireSales } from "@/lib/sales-auth";
import { signOutAraujo } from "@/app/actions/auth";

/* Minha agenda em tela própria: abre só a agenda do dono/sócio, sem o menu do Painel.
   Pede o login normal (cada um vê só os seus compromissos). Dá para salvar na tela inicial. */

export const metadata: Metadata = {
  title: { default: "Minha agenda", template: "%s · Minha agenda" },
  robots: { index: false, follow: false },
  applicationName: "Minha agenda",
  appleWebApp: { capable: true, title: "Minha agenda", statusBarStyle: "black-translucent" },
  manifest: "/icons/araujo/minha-agenda.webmanifest",
  icons: { icon: "/icons/araujo/icon-192.png", apple: "/icons/araujo/apple-touch-icon.png" },
};
export const dynamic = "force-dynamic";

export default async function OwnerAgendaLayout({ children }: { children: React.ReactNode }) {
  await requireSales("/minha-agenda");
  return (
    <div className="min-h-dvh bg-mist pb-16">
      <header className="sticky top-0 z-20 bg-[#0B0414] text-white">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between gap-3 px-4">
          <a href="https://araujotechsistemas.com" aria-label="Site da Araújo Tech" className="shrink-0" data-testid="owner-logo"><Image src={araujoLogo} alt="Araújo Tech Sistemas" priority sizes="160px" className="h-9 w-auto select-none" draggable={false} /></a>
          <div className="flex items-center gap-2">
            <Link href="/comercial" className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-sm text-white/80" data-testid="owner-to-panel">
              <LayoutGrid className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Painel
            </Link>
            <form action={signOutAraujo}>
              <button className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 text-white/80" aria-label="Sair">
                <LogOut className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </form>
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-3xl">{children}</div>
    </div>
  );
}
