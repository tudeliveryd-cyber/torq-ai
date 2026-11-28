"use client";

import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { saveClient, saveShopVehicle } from "@/app/actions/workshop";
import { Field, Input, Select } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { WsForm } from "@/components/workshop/ui";
import { fuelTypes, vehicleCategories } from "@/lib/supabase/types";
import { sortCategoriesBySpecialty } from "@/lib/specialties";
import type { Dictionary } from "@/lib/i18n/dictionaries/pt";
import type { ShopVehicle } from "@/lib/workshop";

type W = Dictionary["app"]["workshop"];
type G = Dictionary["app"]["garage"];

export interface ShopClient {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  document: string | null;
  notes: string | null;
}

export function ClientForm({ t, client, submit }: { t: W; client?: ShopClient; submit: string }) {
  const f = t.fields;
  return (
    <WsForm action={saveClient} errors={t.errors} saved={t.saved}>
      {client && <input type="hidden" name="id" value={client.id} />}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label={f.clientName} className="sm:col-span-2">
          <Input name="name" defaultValue={client?.name} required minLength={2} maxLength={120} />
        </Field>
        <Field label={f.phone}>
          <Input name="phone" type="tel" defaultValue={client?.phone ?? ""} maxLength={30} />
        </Field>
        <Field label={f.email}>
          <Input name="email" type="email" defaultValue={client?.email ?? ""} maxLength={120} />
        </Field>
        <Field label={f.document}>
          <Input name="document" defaultValue={client?.document ?? ""} maxLength={30} />
        </Field>
        <Field label={f.notes} className="sm:col-span-2">
          <textarea name="notes" defaultValue={client?.notes ?? ""} maxLength={1000} rows={3} className="w-full rounded-lg border border-mist-200 bg-white px-3 py-2 text-[15px] outline-none focus:border-brand" />
        </Field>
      </div>
      <SubmitButton>{submit}</SubmitButton>
    </WsForm>
  );
}

export function EditClient({ t, client, common }: { t: W; client: ShopClient; common: Dictionary["app"]["common"] }) {
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <Button variant="ghost" size="sm" className="border border-mist-200 bg-white" onClick={() => setOpen(true)}>
        <Pencil className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        {t.clients.edit}
      </Button>
    );
  return (
    <div className="rounded-xl border border-mist-200 bg-white p-5">
      <ClientForm t={t} client={client} submit={common.save} />
      <Button variant="ghost" size="sm" className="mt-2" onClick={() => setOpen(false)}>{common.cancel}</Button>
    </div>
  );
}

export function ShopVehicleForm({ t, g, clientId, vehicle, submit, specialties }: { t: W; g: G; clientId: string; vehicle?: ShopVehicle; submit: string; specialties?: string[] | null }) {
  const categories = sortCategoriesBySpecialty(vehicleCategories, specialties);
  const f = t.fields;
  const maxYear = new Date().getFullYear() + 1;
  return (
    <WsForm action={saveShopVehicle} errors={t.errors} saved={t.saved} resetOnSuccess={!vehicle}>
      <input type="hidden" name="client_id" value={clientId} />
      {vehicle && <input type="hidden" name="id" value={vehicle.id} />}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Field label={g.fields.category}>
          <Select name="category" defaultValue={vehicle?.category ?? categories[0] ?? "car"}>
            {categories.map((c) => (
              <option key={c} value={c}>{g.categories[c]}</option>
            ))}
          </Select>
        </Field>
        <Field label={g.fields.make}>
          <Input name="make" defaultValue={vehicle?.make} required maxLength={40} />
        </Field>
        <Field label={g.fields.model}>
          <Input name="model" defaultValue={vehicle?.model} required maxLength={60} />
        </Field>
        <Field label={g.fields.year}>
          <Input name="year" type="number" inputMode="numeric" min={1950} max={maxYear} defaultValue={vehicle?.year ?? ""} />
        </Field>
        <Field label={f.plate}>
          <Input name="plate" defaultValue={vehicle?.plate ?? ""} maxLength={12} className="uppercase" />
        </Field>
        <Field label={g.fields.engine}>
          <Input name="engine" defaultValue={vehicle?.engine ?? ""} maxLength={40} />
        </Field>
        <Field label={g.fields.fuel}>
          <Select name="fuel" defaultValue={vehicle?.fuel ?? ""}>
            <option value="">—</option>
            {fuelTypes.map((x) => (
              <option key={x} value={x}>{g.fuels[x]}</option>
            ))}
          </Select>
        </Field>
        <Field label={`${f.mileage} / ${g.fields.hours}`}>
          <Input name="mileage" type="number" inputMode="numeric" min={0} defaultValue={vehicle?.mileage ?? ""} />
        </Field>
        <Field label={f.vin}>
          <Input name="vin" defaultValue={vehicle?.vin ?? ""} maxLength={20} className="uppercase" />
        </Field>
        <Field label={f.notes} className="sm:col-span-3">
          <Input name="notes" defaultValue={vehicle?.notes ?? ""} maxLength={1000} />
        </Field>
      </div>
      <SubmitButton size="sm">
        {!vehicle && <Plus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />}
        {submit}
      </SubmitButton>
    </WsForm>
  );
}
