import type { Metadata } from "next";
import { Wrench } from "lucide-react";
import { PageHeader } from "@/components/app/app-shell";
import { ButtonLink } from "@/components/ui/button";
import { Alert } from "@/components/ui/field";
import { WorkshopNav } from "@/components/workshop/subnav";
import { WorkshopForm } from "@/components/workshop/workshop-form";
import { getDictionary } from "@/lib/i18n/server";
import { createClient, getProfile, requireUser } from "@/lib/supabase/server";
import { getMyWorkshop } from "@/lib/workshop";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDictionary();
  return { title: t.app.workshop.title };
}

export default async function WorkshopLayout({ children }: { children: React.ReactNode }) {
  await requireUser("/oficina");
  const [{ t }, mine, profile] = await Promise.all([getDictionary(), getMyWorkshop(), getProfile()]);
  const w = t.app.workshop;

  if (!mine?.workshop) {
    const supabase = await createClient();
    const { data: plan } = profile ? await supabase.from("plans").select("allow_workshop").eq("id", profile.plan_id).maybeSingle() : { data: null };
    return (
      <div className="mx-auto max-w-2xl space-y-8 px-4 py-8 sm:px-8 sm:py-10">
        <PageHeader title={w.title} />
        {profile?.account_type !== "workshop" ? (
          <section className="rounded-xl border border-mist-200 bg-white px-6 py-14 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-mist-200">
              <Wrench className="h-6 w-6 text-graphite-600" strokeWidth={1.5} aria-hidden="true" />
            </span>
            <p className="mx-auto mt-4 max-w-sm text-graphite-600">{w.workshopOnly}</p>
          </section>
        ) : plan?.allow_workshop ? (
          <section className="rounded-xl border border-mist-200 bg-white p-6 sm:p-8">
            <h2 className="font-semibold">{w.setupTitle}</h2>
            <p className="mb-6 mt-1 text-sm text-graphite-600">{w.setupText}</p>
            <WorkshopForm t={w} submit={w.create} />
          </section>
        ) : (
          <section className="rounded-xl border border-mist-200 bg-white px-6 py-14 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-mist-200">
              <Wrench className="h-6 w-6 text-graphite-600" strokeWidth={1.5} aria-hidden="true" />
            </span>
            <p className="mx-auto mt-4 max-w-sm text-graphite-600">{profile?.segment === "heavy" ? w.planRequiredHeavy : w.planRequired}</p>
            <ButtonLink href="/conta/assinatura" className="mt-6">{w.seePlans}</ButtonLink>
          </section>
        )}
      </div>
    );
  }

  const nav = [
    { href: "/oficina", label: w.nav.home, icon: "home" },
    { href: "/oficina/clientes", label: w.nav.clients, icon: "clients" },
    { href: "/oficina/os", label: w.nav.orders, short: w.nav.ordersShort, icon: "orders" },
    { href: "/oficina/agenda", label: w.nav.agenda, icon: "agenda" },
    // Relatórios financeiros: somente o responsável
    ...(mine?.role === "owner" ? [{ href: "/oficina/relatorios", label: w.nav.reports, icon: "reports" }] : []),
    { href: "/oficina/configuracoes", label: w.nav.settings, icon: "settings" },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-8 sm:py-10">
      <div>
        <p className="text-[12.5px] font-medium text-graphite-500">{w.title}</p>
        <p className="h-display mt-1 text-xl">{mine.workshop.name}</p>
      </div>
      <WorkshopNav items={nav} />
      {!mine.canWrite && (
        <Alert tone="info">
          {w.readOnly}{" "}
          {mine.role === "owner" && <a href="/conta/assinatura" className="font-medium text-brand">{w.seePlans}</a>}
        </Alert>
      )}
      {children}
    </div>
  );
}
