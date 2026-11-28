"use client";

import { createAppointment, searchPickerClients, setAppointmentStatus } from "@/app/actions/workshop";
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
}: {
  t: W;
  clients: { id: string; name: string }[];
  vehicles: { id: string; client_id: string; label: string }[];
  defaultDate: string;
  totalClients?: number;
}) {
  const f = t.fields;
  return (
    <WsForm action={createAppointment} errors={t.errors} saved={t.saved} resetOnSuccess>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <Field label={f.title} className="sm:col-span-4">
          <Input name="title" required maxLength={120} />
        </Field>
        <Field label={f.date}>
          <Input name="date" type="date" required defaultValue={defaultDate} />
        </Field>
        <Field label={f.start}>
          <Input name="start" type="time" required defaultValue="08:00" step={900} />
        </Field>
        <Field label={f.duration}>
          <Select name="duration" defaultValue="60">
            {Object.entries(t.durations).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </Select>
        </Field>
      </div>
      <ClientVehiclePicker clients={clients} vehicles={vehicles} labels={pickerLabels(t, clients.length, totalClients)} required={false} total={totalClients} search={searchPickerClients} />
      <Field label={f.notes}>
        <Input name="notes" maxLength={1000} />
      </Field>
      <SubmitButton>{t.agenda.new}</SubmitButton>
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
