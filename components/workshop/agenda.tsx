"use client";

import { createAppointment, searchPickerClients, setAppointmentStatus, updateAppointment } from "@/app/actions/workshop";
import { Field, Input, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { ClientVehiclePicker, pickerLabels, WsForm } from "@/components/workshop/ui";
import type { Dictionary } from "@/lib/i18n/dictionaries/pt";
import { useTransition } from "react";

type W = Dictionary["app"]["workshop"];

export function AppointmentForm({
  t,
  clients,
  vehicles,
  defaultDate,
  totalClients,
  appointment,
  submit,
}: {
  t: W;
  clients: { id: string; name: string }[];
  vehicles: { id: string; client_id: string; label: string }[];
  defaultDate: string;
  totalClients?: number;
  /** Edição/remarcação de um agendamento existente. */
  appointment?: { id: string; title: string; date: string; start: string; duration: number; client_id: string | null; vehicle_id: string | null; notes: string | null };
  submit?: string;
}) {
  const f = t.fields;
  const a = appointment;
  // Duração fora da lista (ex.: 45 min): entra como opção, para não mudar ao salvar
  const durationOptions: Record<string, string> = { ...t.durations };
  if (a && !(String(a.duration) in durationOptions) && a.duration >= 15 && a.duration <= 720) durationOptions[String(a.duration)] = `${a.duration} min`;
  const dur = a ? String(a.duration) : "60";
  return (
    <WsForm action={a ? updateAppointment : createAppointment} errors={t.errors} saved={t.saved} resetOnSuccess={!a}>
      {a && <input type="hidden" name="id" value={a.id} />}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <Field label={f.title} className="sm:col-span-4">
          <Input name="title" required maxLength={120} defaultValue={a?.title} />
        </Field>
        <Field label={f.date}>
          <Input name="date" type="date" required defaultValue={a?.date ?? defaultDate} />
        </Field>
        <Field label={f.start}>
          <Input name="start" type="time" required defaultValue={a?.start ?? "08:00"} step={900} />
        </Field>
        <Field label={f.duration}>
          <Select name="duration" defaultValue={dur}>
            {Object.entries(durationOptions).sort((x, y) => Number(x[0]) - Number(y[0])).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </Select>
        </Field>
      </div>
      <ClientVehiclePicker clients={clients} vehicles={vehicles} labels={pickerLabels(t, clients.length, totalClients)} required={false} total={totalClients} search={searchPickerClients} defaultClient={a?.client_id ?? undefined} defaultVehicle={a?.vehicle_id ?? undefined} />
      <Field label={f.notes}>
        <Input name="notes" maxLength={1000} defaultValue={a?.notes ?? undefined} />
      </Field>
      <SubmitButton>{submit ?? t.agenda.new}</SubmitButton>
    </WsForm>
  );
}

export function AppointmentStatus({ id, status, labels, disabled }: { id: string; status: string; labels: Record<string, string>; disabled?: boolean }) {
  const [pending, start] = useTransition();
  return (
    <select
      aria-label="Status"
      className="h-8 w-full max-w-full rounded-md border border-mist-200 bg-white px-2 text-xs text-graphite outline-none focus:border-brand disabled:opacity-60"
      defaultValue={status}
      disabled={disabled || pending}
      onChange={(e) => {
        const v = e.target.value;
        start(async () => void (await setAppointmentStatus(id, v)));
      }}
    >
      {Object.entries(labels).map(([k, v]) => (
        <option key={k} value={k}>{v}</option>
      ))}
    </select>
  );
}
