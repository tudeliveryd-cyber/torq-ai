import type { Metadata } from "next";
import Link from "@/components/app/app-link";
import { notFound } from "next/navigation";
import { FileText, MessageSquareText, Pencil } from "lucide-react";
import { BackLink } from "@/components/app/back-link";
import { ConfirmDelete } from "@/components/app/confirm-delete";
import { ButtonLink } from "@/components/ui/button";
import { deleteVehicle } from "@/app/actions/vehicles";
import { getDictionary } from "@/lib/i18n/server";
import { createClient, requireUser } from "@/lib/supabase/server";
import { formatRelative } from "@/lib/format";
import { usesHours, type Conversation, type Vehicle } from "@/lib/supabase/types";
import { isUuid } from "@/lib/validations/common";

async function load(id: string) {
  if (!isUuid(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("vehicles").select("*").eq("id", id).maybeSingle();
  return (data as Vehicle | null) ?? null;
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const v = await load((await params).id);
  return { title: v ? `${v.make} ${v.model}` : "TORQ AI" };
}

export default async function VehiclePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireUser(`/garagem/${id}`);
  const vehicle = await load(id);
  if (!vehicle) notFound();

  const supabase = await createClient();
  const [{ t, locale }, { data: convs }, { data: reports }] = await Promise.all([
    getDictionary(),
    supabase.from("conversations").select("*").eq("vehicle_id", id).order("updated_at", { ascending: false }),
    supabase.from("reports").select("id, number, created_at, conversation_id").eq("vehicle_id", id).order("created_at", { ascending: false }).limit(20),
  ]);
  const g = t.app.garage;
  const nf = (n: number) => n.toLocaleString(locale === "pt" ? "pt-BR" : "es-PY");

  const specs = [
    { label: g.fields.category, value: g.categories[vehicle.category ?? "car"] },
    { label: g.fields.year, value: String(vehicle.year) },
    { label: g.fields.engine, value: vehicle.engine ?? "—" },
    { label: g.fields.fuel, value: g.fuels[vehicle.fuel] },
    usesHours(vehicle.category)
      ? { label: g.fields.hours, value: `${nf(vehicle.mileage)} ${g.hoursUnit}`, mono: true }
      : { label: g.fields.mileage, value: `${nf(vehicle.mileage)} ${g.km}`, mono: true },
    { label: g.fields.plate, value: vehicle.plate ?? "—", mono: true },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-8 sm:py-10">
      <BackLink href="/garagem" label={g.title} />

      <section className="overflow-hidden rounded-xl border border-mist-200 bg-white">
        <div className="flex flex-col gap-4 bg-graphite p-6 text-white sm:flex-row sm:items-end sm:justify-between sm:p-8">
          <div>
            <p className="text-[12.5px] font-medium text-white/50">{vehicle.make}</p>
            <h1 className="h-display mt-2 text-3xl">{vehicle.model}</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <ButtonLink href={`/assistente?veiculo=${vehicle.id}`}>
              <MessageSquareText className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              {g.startConsult}
            </ButtonLink>
            <ButtonLink href={`/garagem/${vehicle.id}/editar`} variant="outline-light">
              <Pencil className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              {t.app.common.edit}
            </ButtonLink>
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-px bg-mist-200 sm:grid-cols-5">
          {specs.map((s) => (
            <div key={s.label} className="bg-white px-6 py-5">
              <dt className="text-[12.5px] font-medium text-graphite-500">{s.label}</dt>
              <dd className={s.mono ? "mt-1.5 tabular-nums text-sm" : "mt-1.5 text-sm"}>{s.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="rounded-xl border border-mist-200 bg-white">
        <h2 className="border-b border-mist-200 px-6 py-4 font-semibold">{g.history}</h2>
        {convs?.length ? (
          <ul className="divide-y divide-mist-200">
            {(convs as Conversation[]).map((c) => (
              <li key={c.id}>
                <Link href={`/assistente/${c.id}`} className="flex items-center justify-between gap-4 px-6 py-4 hover:bg-mist/50">
                  <span className="truncate text-sm font-medium">{c.title || t.app.assistant.untitled}</span>
                  <span className="shrink-0 text-xs text-graphite-500">{formatRelative(c.updated_at, locale)}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-6 py-5 text-sm text-graphite-600">{g.noHistory}</p>
        )}
      </section>

      <section className="rounded-xl border border-mist-200 bg-white">
        <h2 className="border-b border-mist-200 px-6 py-4 font-semibold">{g.reports}</h2>
        {reports?.length ? (
          <ul className="divide-y divide-mist-200">
            {(reports as { id: string; number: string; created_at: string; conversation_id: string }[]).map((r) => (
              <li key={r.id}>
                <Link href={`/assistente/${r.conversation_id}`} className="flex items-center justify-between gap-4 px-6 py-4 hover:bg-mist/50">
                  <span className="flex items-center gap-3">
                    <FileText className="h-4 w-4 text-graphite-500" strokeWidth={1.75} aria-hidden="true" />
                    <span className="tabular-nums text-sm">{r.number}</span>
                  </span>
                  <span className="shrink-0 text-xs text-graphite-500">{formatRelative(r.created_at, locale)}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-6 py-5 text-sm text-graphite-600">{g.noReports}</p>
        )}
      </section>

      <ConfirmDelete
        action={deleteVehicle.bind(null, vehicle.id)}
        label={t.app.common.delete}
        confirmLabel={t.app.common.confirmDelete}
        cancelLabel={t.app.common.cancel}
        warning={g.deleteWarn}
      />
    </div>
  );
}
