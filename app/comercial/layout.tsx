import type { Metadata } from "next";
import { ArrowLeft, LogOut } from "lucide-react";
import Link from "@/components/app/app-link";
import Image from "next/image";
import araujoLogo from "@/public/brand/araujo-tech-logo-branco.png";
import { SalesNav } from "@/components/admin/sales-nav";
import { requireSales } from "@/lib/sales-auth";
import { signOutAraujo } from "@/app/actions/auth";
import { todayAsuncion } from "@/lib/sales";

export const metadata: Metadata = {
  title: { default: "Painel Araújo Tech", template: "%s · Painel Araújo Tech" },
  robots: { index: false, follow: false },
  // Ícone e nome próprios ao adicionar o painel à tela inicial (sem mexer no ícone do TORQ AI)
  applicationName: "Painel Araújo Tech",
  appleWebApp: { capable: true, title: "Painel Araújo", statusBarStyle: "black-translucent" },
  manifest: "/icons/araujo/manifest.webmanifest",
  icons: { icon: "/icons/araujo/icon-192.png", apple: "/icons/araujo/apple-touch-icon.png" },
};
export const dynamic = "force-dynamic";

export default async function SalesLayout({ children }: { children: React.ReactNode }) {
  const { supabase, isAdmin, name } = await requireSales();
  const [{ data: open }, { data: clients }, { count: mineLate }] = await Promise.all([
    supabase.from("sales_visits").select("*").eq("status", "scheduled").limit(2000),
    supabase.from("sales_clients").select("*").eq("status", "active").limit(2000),
    // Minha agenda (migração 34): meus compromissos atrasados. Sem a migração, só fica vazio.
    supabase.from("sales_owner_tasks").select("id", { count: "exact", head: true }).is("deleted_at", null).is("done_at", null).lt("starts_at", `${todayAsuncion()}T00:00:00-03:00`),
  ]);
  const pending = (open ?? []).filter((r: { parent_id: string | null; kind: string; deleted_at?: string | null }) => r.parent_id && r.kind !== "install" && !r.deleted_at).length;
  // Clientes com vencimento em aberto até hoje (atrasados ou vencendo hoje)
  let late = 0;
  if ((clients ?? []).length) {
    const { billingStatus } = await import("@/lib/sales");
    const { data: pays } = await supabase.from("sales_client_payments").select("client_id, period").limit(20000);
    const paid = new Map<string, Set<string>>();
    for (const p of (pays ?? []) as { client_id: string; period: string }[]) (paid.get(p.client_id) ?? paid.set(p.client_id, new Set()).get(p.client_id)!).add(p.period);
    const today = todayAsuncion();
    late = (clients as { id: string; start_date: string; due_day: number; first_due?: string | null; trial_until?: string | null; own_install?: boolean | null; needs_review?: boolean | null }[]).filter((c) => !c.trial_until && !c.own_install && billingStatus(c, paid.get(c.id) ?? new Set(), today).days <= 0).length;
  }
  return (
    <div className="min-h-dvh bg-mist pb-16">
      <header className="sticky top-0 z-20 bg-[#0B0414] text-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <a href="https://araujotechsistemas.com" aria-label="Site da Araújo Tech" className="shrink-0"><Image src={araujoLogo} alt="Araújo Tech Sistemas" priority sizes="180px" className="h-10 w-auto select-none" draggable={false} data-testid="painel-logo" /></a>
            <span className="eyebrow shrink-0 rounded border border-white/40 px-1.5 py-0.5 text-[10px] text-white">Painel</span>
          </div>
          {isAdmin ? (
            <Link href="/admin" className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-sm text-white/80">
              <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Admin
            </Link>
          ) : (
            <form action={signOutAraujo}>
              <button className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-sm text-white/80" data-testid="sales-logout">
                <LogOut className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Sair
              </button>
            </form>
          )}
        </div>
      </header>
      <div className="mx-auto max-w-7xl space-y-5 px-4 pt-6 sm:px-8 sm:pt-8">
        <div className="space-y-2">
          <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-brand">Araújo Tech · {name}</p>
          <SalesNav pending={pending} late={late} mine={mineLate ?? 0} admin={isAdmin} />
        </div>
        <div className="-mx-4 sm:-mx-8">{children}</div>
      </div>
    </div>
  );
}
