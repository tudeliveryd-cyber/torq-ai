import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/app/app-shell";
import { VehicleForm } from "@/components/app/vehicle-form";
import { BackLink } from "@/components/app/back-link";
import { getDictionary } from "@/lib/i18n/server";
import { getProfile, createClient, requireUser } from "@/lib/supabase/server";
import { isUuid } from "@/lib/validations/common";
import { getPlanFeatures } from "@/lib/usage";
import type { Vehicle } from "@/lib/supabase/types";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDictionary();
  return { title: t.app.garage.editTitle };
}

export default async function EditVehiclePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/garagem/${id}/editar`);
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const [{ t }, { data }, features, profile] = await Promise.all([getDictionary(), supabase.from("vehicles").select("*").eq("id", id).maybeSingle(), getPlanFeatures(supabase, user.id), getProfile()]);
  if (!data) notFound();
  const vehicle = data as Vehicle;

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-8 sm:py-10">
      <BackLink href={`/garagem/${id}`} label={`${vehicle.make} ${vehicle.model}`} />
      <PageHeader title={t.app.garage.editTitle} />
      <div className="rounded-xl border border-mist-200 bg-white p-6 sm:p-8">
        <VehicleForm t={t.app.garage} common={t.app.common} vehicle={vehicle} allowHeavy={features.allowHeavy} planSpecialties={features.planSpecialties} specialties={profile?.specialties} />
      </div>
    </div>
  );
}
