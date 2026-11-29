import type { Metadata } from "next";
import { Chat } from "@/components/assistant/chat";
import { ButtonLink } from "@/components/ui/button";
import { getDictionary } from "@/lib/i18n/server";
import { createClient, requireUser } from "@/lib/supabase/server";
import { getUsage } from "@/lib/usage";
import { getMyWorkshop } from "@/lib/workshop";
import { fmt } from "@/lib/i18n/format";
import { vehicleLabel, type Vehicle } from "@/lib/supabase/types";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDictionary();
  return { title: t.app.assistant.newChat };
}

export default async function NewChatPage({ searchParams }: { searchParams: Promise<{ veiculo?: string }> }) {
  const user = await requireUser("/assistente");
  const supabase = await createClient();
  const [{ t, locale }, { data }, usage, sp] = await Promise.all([
    getDictionary(),
    supabase.from("vehicles").select("*").order("created_at", { ascending: false }),
    getUsage(supabase, user.id),
    searchParams,
  ]);
  const vehicles = (data ?? []) as Vehicle[];
  const preselected = vehicles.find((v) => v.id === sp.veiculo)?.id ?? (vehicles.length === 1 ? vehicles[0].id : null);

  if (usage?.plan.id === "free") {
    const d = t.app.dashboard;
    const mine = await getMyWorkshop();
    if (mine?.workshop && mine.role === "staff") {
      // Integrante da equipe de uma oficina: a área da oficina está liberada; a IA é individual
      return (
        <section className="mx-auto max-w-xl rounded-xl border border-mist-200 bg-white p-8 text-center" data-testid="team-notice">
          <h1 className="h-display text-2xl">{fmt(d.teamTitle, { name: mine.workshop.name })}</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-graphite-600">{d.teamText}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <ButtonLink href="/oficina">{d.teamCta}</ButtonLink>
            <ButtonLink href="/conta/assinatura" variant="secondary">{d.teamPlans}</ButtonLink>
          </div>
        </section>
      );
    }
    return (
      <section className="mx-auto max-w-xl rounded-xl border border-mist-200 bg-white p-8 text-center">
        <h1 className="h-display text-2xl">{d.noPlanTitle}</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-graphite-600">{t.app.assistant.errors.no_plan}</p>
        <ButtonLink href="/conta/assinatura" className="mt-6">{d.noPlanCta}</ButtonLink>
      </section>
    );
  }

  return (
    <Chat
      key="new"
      t={t.app.assistant}
      dt={t.app.diagnosis}
      locale={locale}
      initialDiagnosis={null}
      initialDiagnosisAt={null}
      diagnosisStale={false}
      hasGarageVehicle={false}
      common={t.app.common}
      conversation={null}
      initialMessages={[]}
      vehicles={vehicles.map((v) => ({ id: v.id, label: vehicleLabel(v) }))}
      vehicleLabel={null}
      preselectedVehicleId={preselected}
      remaining={usage?.remaining ?? null}
      limit={usage?.limit ?? null}
      perDiagnosis={usage?.plan.quota_unit === "diagnosis"}
      allowMedia={!!usage?.plan.allow_media}
      allowReports={!!usage?.plan.allow_reports}
    />
  );
}
