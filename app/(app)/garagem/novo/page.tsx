import type { Metadata } from "next";
import { PageHeader } from "@/components/app/app-shell";
import { VehicleForm } from "@/components/app/vehicle-form";
import { BackLink } from "@/components/app/back-link";
import { getDictionary } from "@/lib/i18n/server";
import { getProfile, createClient, requireUser } from "@/lib/supabase/server";
import { getPlanFeatures } from "@/lib/usage";
import { isUuid } from "@/lib/validations/common";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDictionary();
  return { title: t.app.garage.newTitle };
}

const clip = (v: string | undefined, max: number) => (v ? v.slice(0, max) : undefined);

export default async function NewVehiclePage({
  searchParams,
}: {
  searchParams: Promise<{ marca?: string; modelo?: string; ano?: string; motor?: string; conversa?: string }>;
}) {
  const user = await requireUser("/garagem/novo");
  const supabase = await createClient();
  const [{ t }, sp, features, profile] = await Promise.all([getDictionary(), searchParams, getPlanFeatures(supabase, user.id), getProfile()]);
  const prefill = {
    make: clip(sp.marca, 40),
    model: clip(sp.modelo, 60),
    year: sp.ano && /^\d{4}$/.test(sp.ano) ? sp.ano : undefined,
    engine: clip(sp.motor, 40),
  };
  const conversationId = isUuid(sp.conversa) ? sp.conversa : undefined;
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-8 sm:py-10">
      <BackLink href={conversationId ? `/assistente/${conversationId}` : "/garagem"} label={conversationId ? t.app.assistant.title : t.app.garage.title} />
      <PageHeader title={t.app.garage.newTitle} />
      <div className="rounded-xl border border-mist-200 bg-white p-6 sm:p-8">
        <VehicleForm t={t.app.garage} common={t.app.common} prefill={prefill} conversationId={conversationId} allowHeavy={features.allowHeavy} planSpecialties={features.planSpecialties} specialties={profile?.specialties} />
      </div>
    </div>
  );
}
