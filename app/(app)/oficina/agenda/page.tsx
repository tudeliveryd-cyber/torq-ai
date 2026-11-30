import Link from "@/components/app/app-link";
import clsx from "clsx";
import { ChevronLeft, ChevronRight, MessageCircle, Pencil } from "lucide-react";
import { waLink } from "@/lib/whatsapp";
import { fmt } from "@/lib/i18n/format";
import { numTag } from "@/lib/workshop";
import { ConfirmDelete } from "@/components/app/confirm-delete";
import { deleteAppointment } from "@/app/actions/workshop";
import { buttonClass } from "@/components/ui/button";
import { AppointmentForm, AppointmentStatus } from "@/components/workshop/agenda";
import { getDictionary } from "@/lib/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { pickerClients } from "@/lib/workshop-search";
import { addDays, getMyWorkshop, localDay, shopTime, shopVehicleLabel, shopWeekday, weekStart, workshopTz, zonedToUtc, type ShopVehicle } from "@/lib/workshop";

export default async function AgendaPage({ searchParams }: { searchParams: Promise<{ semana?: string; editar?: string }> }) {
  const [{ t, locale }, mine, sp] = await Promise.all([getDictionary(), getMyWorkshop(), searchParams]);
  if (!mine?.workshop) return null; // o layout mostra o cadastro da oficina
  const ws = mine.workshop;
  const w = t.app.workshop;
  const tz = workshopTz(ws.country);
  const today = localDay(new Date(), tz);
  const start = weekStart(sp.semana && /^\d{4}-\d{2}-\d{2}$/.test(sp.semana) ? sp.semana : today);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const supabase = await createClient();
  const [{ data: appts }, { clients: picker, total: totalClients }] = await Promise.all([
    supabase
      .from("appointments")
      .select("id, title, starts_at, ends_at, status, notes, clients(name, phone), shop_vehicles(make, model, year, plate)")
      .eq("workshop_id", ws.id)
      .gte("starts_at", zonedToUtc(start, "00:00", tz).toISOString())
      .lt("starts_at", zonedToUtc(addDays(start, 7), "00:00", tz).toISOString())
      .order("starts_at"),
    pickerClients(supabase, ws.id, { limit: 30 }),
  ]);
  // Edição/remarcação de um agendamento (?editar=<id>)
  const editId = sp.editar && /^[0-9a-f-]{36}$/i.test(sp.editar) ? sp.editar : null;
  const { data: editing } = editId
    ? await supabase.from("appointments").select("id, title, starts_at, ends_at, notes, client_id, vehicle_id, clients(id, name), shop_vehicles(id, client_id, make, model, year, plate)").eq("id", editId).eq("workshop_id", ws.id).maybeSingle()
    : { data: null };
  const pickClients = picker.map((c) => ({ id: c.id, name: c.name }));
  const pickVehicles = picker.flatMap((c) => c.vehicles.map((v) => ({ id: v.id, client_id: c.id, label: v.label })));
  if (editing) {
    const ec = editing.clients as unknown as { id: string; name: string } | null;
    const ev = editing.shop_vehicles as unknown as (Pick<ShopVehicle, "make" | "model" | "year" | "plate"> & { id: string; client_id: string }) | null;
    if (ec && !pickClients.some((c) => c.id === ec.id)) pickClients.unshift({ id: ec.id, name: ec.name });
    if (ev && !pickVehicles.some((v) => v.id === ev.id)) pickVehicles.unshift({ id: ev.id, client_id: ev.client_id, label: shopVehicleLabel(ev) });
  }
  const weekParam = `semana=${start}`;
  const byDay = new Map<string, NonNullable<typeof appts>>();
  for (const a of appts ?? []) {
    const d = localDay(a.starts_at, tz);
    byDay.set(d, [...(byDay.get(d) ?? []), a]);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="h-display text-2xl">{w.agenda.title}</h1>
        <div className="flex items-center gap-1">
          <Link href={`/oficina/agenda?semana=${addDays(start, -7)}`} className={buttonClass("ghost", "sm", "border border-mist-200 bg-white px-2")} aria-label={w.agenda.prev} title={w.agenda.prev}>
            <ChevronLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </Link>
          <Link href="/oficina/agenda" className={buttonClass("ghost", "sm", "border border-mist-200 bg-white")}>{w.agenda.today}</Link>
          <Link href={`/oficina/agenda?semana=${addDays(start, 7)}`} className={buttonClass("ghost", "sm", "border border-mist-200 bg-white px-2")} aria-label={w.agenda.next} title={w.agenda.next}>
            <ChevronRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-7">
        {days.map((d) => {
          const list = byDay.get(d) ?? [];
          return (
            <section key={d} className={clsx("rounded-xl border bg-white", d === today ? "border-brand" : "border-mist-200", list.length === 0 && "flex items-center justify-between lg:block")}>
              <h2 className={clsx("border-mist-200 px-3 py-2 text-xs font-medium capitalize", list.length === 0 ? "lg:border-b" : "border-b", d === today ? "text-brand" : "text-graphite-600")}>{shopWeekday(d, locale)}</h2>
              {list.length === 0 ? (
                <p className="px-3 py-2 text-xs text-graphite-500 lg:py-6">{w.agenda.empty}</p>
              ) : (
                <ul className="divide-y divide-mist-200">
                  {list.map((a) => {
                    const v = a.shop_vehicles as unknown as Pick<ShopVehicle, "make" | "model" | "year" | "plate"> | null;
                    const c = a.clients as unknown as { name: string; phone: string | null } | null;
                    const when = new Intl.DateTimeFormat(numTag(locale), { timeZone: tz, weekday: "long", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(a.starts_at));
                    const remind = c && ["scheduled", "confirmed"].includes(a.status) && a.starts_at > new Date().toISOString()
                      ? waLink(fmt(w.remind.msg, { client: c.name.trim().split(/\s+/)[0], workshop: ws.name, when, title: a.title }), c.phone, ws.country)
                      : null;
                    return (
                      <li key={a.id} className={clsx("space-y-1.5 px-3 py-2.5", ["canceled", "no_show"].includes(a.status) && "opacity-60")}>
                        <p className="tabular-nums text-xs text-graphite-500">{shopTime(a.starts_at, locale, tz)}–{shopTime(a.ends_at, locale, tz)}</p>
                        <p className={clsx("text-sm font-medium leading-snug", a.status === "canceled" && "line-through")}>{a.title}</p>
                        {(c || v) && <p className="text-xs leading-snug text-graphite-600">{[c?.name, v && shopVehicleLabel(v)].filter(Boolean).join(" · ")}</p>}
                        {a.notes && <p className="text-xs text-graphite-500">{a.notes}</p>}
                        <AppointmentStatus id={a.id} status={a.status} labels={w.agenda.status} disabled={!mine!.canWrite} />
                        {remind && mine!.canWrite && (
                          <a href={remind} target="_blank" rel="noopener" className="tap mr-3 gap-1 text-xs font-medium text-emerald-700" data-testid="appt-remind">
                            <MessageCircle className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                            {w.remind.button}
                          </a>
                        )}
                        {mine!.canWrite && (
                          <Link href={`/oficina/agenda?${weekParam}&editar=${a.id}#editar`} className="tap gap-1 text-xs font-medium text-brand" data-testid="appt-edit">
                            <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                            {w.agenda.edit}
                          </Link>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })}
      </div>

      {mine!.canWrite && editing && (
        <section id="editar" className="scroll-mt-24 rounded-xl border border-brand bg-white p-5 sm:p-6" data-testid="appt-editor">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="font-semibold">{w.agenda.edit}</h2>
            <Link href={`/oficina/agenda?${weekParam}`} className="text-sm text-graphite-600 hover:text-graphite">{t.app.common.cancel}</Link>
          </div>
          <AppointmentForm
            t={w}
            clients={pickClients}
            vehicles={pickVehicles}
            totalClients={totalClients}
            defaultDate={localDay(editing.starts_at, tz)}
            submit={t.app.common.save}
            appointment={{
              id: editing.id,
              title: editing.title,
              date: localDay(editing.starts_at, tz),
              start: new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: tz }).format(new Date(editing.starts_at)),
              duration: Math.round((new Date(editing.ends_at).getTime() - new Date(editing.starts_at).getTime()) / 60000),
              client_id: editing.client_id,
              vehicle_id: editing.vehicle_id,
              notes: editing.notes,
            }}
          />
          {mine!.role === "owner" && (
            <div className="mt-4 border-t border-mist-200 pt-4">
              <ConfirmDelete action={deleteAppointment.bind(null, editing.id)} label={w.agenda.delete} warning={w.agenda.deleteWarning} confirmLabel={t.app.common.confirmDelete} cancelLabel={t.app.common.cancel} />
            </div>
          )}
        </section>
      )}

      {mine!.canWrite && (
        <section className="rounded-xl border border-mist-200 bg-white p-5 sm:p-6">
          <h2 className="mb-4 font-semibold">{w.agenda.new}</h2>
          <AppointmentForm
            t={w}
            clients={pickClients}
            vehicles={pickVehicles}
            totalClients={totalClients}
            defaultDate={start <= today && today < addDays(start, 7) ? today : start}
          />
        </section>
      )}
    </div>
  );
}
