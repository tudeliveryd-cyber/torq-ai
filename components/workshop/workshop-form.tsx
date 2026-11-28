"use client";

import { saveWorkshop } from "@/app/actions/workshop";
import { Field, Input, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { WsForm } from "@/components/workshop/ui";
import type { Dictionary } from "@/lib/i18n/dictionaries/pt";
import type { Workshop } from "@/lib/workshop";

export function WorkshopForm({ t, workshop, submit, disabled }: { t: Dictionary["app"]["workshop"]; workshop?: Workshop | null; submit: string; disabled?: boolean }) {
  const f = t.fields;
  return (
    <WsForm action={saveWorkshop} errors={t.errors} saved={t.saved}>
      <fieldset disabled={disabled} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label={f.name} className="sm:col-span-2">
          <Input name="name" defaultValue={workshop?.name} required minLength={2} maxLength={120} />
        </Field>
        <Field label={f.legalId}>
          <Input name="legal_id" defaultValue={workshop?.legal_id ?? ""} maxLength={30} />
        </Field>
        <Field label={f.phone}>
          <Input name="phone" type="tel" defaultValue={workshop?.phone ?? ""} maxLength={30} />
        </Field>
        <Field label={f.email}>
          <Input name="email" type="email" defaultValue={workshop?.email ?? ""} maxLength={120} />
        </Field>
        <Field label={f.city}>
          <Input name="city" defaultValue={workshop?.city ?? ""} maxLength={80} />
        </Field>
        <Field label={f.address} className="sm:col-span-2">
          <Input name="address" defaultValue={workshop?.address ?? ""} maxLength={200} />
        </Field>
        <Field label={f.country}>
          <Select name="country" defaultValue={workshop?.country ?? "PY"}>
            {Object.entries(t.countries).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </Select>
        </Field>
        <Field label={f.currency}>
          <Select name="currency" defaultValue={workshop?.currency ?? "PYG"}>
            <option value="PYG">Guaraní (₲)</option>
            <option value="BRL">Real (R$)</option>
            <option value="USD">Dólar (US$)</option>
          </Select>
        </Field>
      </fieldset>
      {!disabled && <SubmitButton>{submit}</SubmitButton>}
    </WsForm>
  );
}
