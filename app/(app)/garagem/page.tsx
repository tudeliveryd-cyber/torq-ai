import type { Metadata } from "next";
import Link from "@/components/app/app-link";
import { VehicleIcon } from "@/components/app/vehicle-icon";
import { Car, Plus } from "lucide-react";
import { PageHeader } from "@/components/app/app-shell";
import { ButtonLink } from "@/components/ui/button";
import { getDictionary } from "@/lib/i18n/server";
import { createClient, requireUser } from "@/lib/supabase/server";
import { usesHours, vehicleLabel, type Vehicle } from "@/lib/supabase/types";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDictionary();
  return { title: t.app.garage.title };
}

export default async function GaragePage() {
  await requireUser("/garagem");
  const supabase = await createClient();
  const [{ t, locale }, { data }] = await Promise.all([
    getDictionary(),
    supabase.from("vehicles").select("*").order("created_at", { ascending: false }),
  ]);
  const g = t.app.garage;
  const vehicles = (data ?? []) as Vehicle[];

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-8 sm:py-10">
      <PageHeader
        title={g.title}
        subtitle={g.subtitle}
        actions={
          <ButtonLink href="/garagem/novo">
            <Plus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            {g.add}
          </ButtonLink>
        }
      />

      {vehicles.length === 0 ? (
        <div className="rounded-xl border border-dashed border-mist-300 bg-white px-6 py-16 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-mist-200">
            <Car className="h-6 w-6 text-graphite-600" strokeWidth={1.5} aria-hidden="true" />
          </span>
          <h2 className="mt-4 font-semibold">{g.emptyTitle}</h2>
          <p className="mt-1 text-sm text-graphite-600">{g.emptyText}</p>
          <ButtonLink href="/garagem/novo" className="mt-6">
            <Plus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            {g.add}
          </ButtonLink>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {vehicles.map((v) => (
            <li key={v.id}>
              <Link href={`/garagem/${v.id}`} className="block h-full rounded-xl border border-mist-200 bg-white p-6 transition-colors hover:border-graphite-500">
                <div className="flex items-start justify-between gap-4">
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-mist-200">
                    <VehicleIcon category={v.category} className="h-5 w-5 text-graphite-600" strokeWidth={1.5} aria-hidden="true" />
                  </span>
                  {v.plate && <span className="rounded border border-mist-200 px-2 py-0.5 tabular-nums text-xs">{v.plate}</span>}
                </div>
                <h2 className="mt-4 font-semibold">{v.make} {v.model}</h2>
                <p className="mt-0.5 text-sm text-graphite-600">{[g.categories[v.category ?? "car"], vehicleLabel({ ...v, make: "", model: "" }).trim()].filter(Boolean).join(" · ")}</p>
                <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-mist-200 pt-4 text-sm">
                  <div>
                    <dt className="text-[12.5px] font-medium text-graphite-500">{g.fields.fuel}</dt>
                    <dd className="mt-1">{g.fuels[v.fuel]}</dd>
                  </div>
                  <div>
                    <dt className="text-[12.5px] font-medium text-graphite-500">{usesHours(v.category) ? g.fields.hours : g.fields.mileage}</dt>
                    <dd className="mt-1 tabular-nums">{v.mileage.toLocaleString(locale === "pt" ? "pt-BR" : "es-PY")} {usesHours(v.category) ? g.hoursUnit : g.km}</dd>
                  </div>
                </dl>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
