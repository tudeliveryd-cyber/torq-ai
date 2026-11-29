"use client";

import { useActionState, useState } from "react";
import { useKeepFormValues } from "@/lib/use-keep-form-values";
import { createVehicle, updateVehicle, type VehicleState } from "@/app/actions/vehicles";
import { Alert, Field, Input, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { ButtonLink } from "@/components/ui/button";
import { commonMakes } from "@/lib/validations/vehicle";
import { fuelTypes, isHeavy, usesHours, vehicleCategories, type Vehicle } from "@/lib/supabase/types";
import { SPECIALTY_OF_CATEGORY, sortCategoriesBySpecialty } from "@/lib/specialties";
import { fmt } from "@/lib/i18n/format";
import type { Dictionary } from "@/lib/i18n/dictionaries/pt";

export function VehicleForm({
  t,
  common,
  vehicle,
  prefill,
  conversationId,
  allowHeavy = true,
  specialties,
  planSpecialties,
}: {
  t: Dictionary["app"]["garage"];
  common: Dictionary["app"]["common"];
  vehicle?: Vehicle;
  prefill?: { make?: string; model?: string; year?: string; engine?: string };
  conversationId?: string;
  /** Plano com veículos pesados; sem ele os tipos pesados aparecem marcados como do plano HEAVY. */
  allowHeavy?: boolean;
  /** Especialidades da conta: os tipos delas aparecem primeiro (todos continuam disponíveis). */
  specialties?: string[] | null;
  /** Especialidades liberadas pelo plano: os outros tipos aparecem marcados como fora do plano. */
  planSpecialties?: readonly string[] | null;
}) {
  const action = vehicle ? updateVehicle.bind(null, vehicle.id) : createVehicle;
  const [state, formAction] = useActionState<VehicleState, FormData>(action, {});
  const keep = useKeepFormValues(Boolean(state.error || state.fieldErrors), state);
  const fe = state.fieldErrors ?? {};
  const f = t.fields;
  const maxYear = new Date().getFullYear() + 1;
  const categories = sortCategoriesBySpecialty(vehicleCategories, specialties);
  const [category, setCategory] = useState<string>(vehicle?.category ?? categories[0] ?? "car");

  return (
    <form ref={keep.ref} onSubmit={keep.onSubmit} action={formAction} className="space-y-6" noValidate>
      {conversationId && <input type="hidden" name="conversationId" value={conversationId} />}
      {state.error === "limit" && <Alert>{fmt(t.limitReached, { max: state.limit ?? 1 })}</Alert>}
      {state.error === "generic" && <Alert>{t.errors.generic}</Alert>}
      {state.error === "notFound" && <Alert>{t.errors.notFound}</Alert>}
      {state.error === "heavy" && (
        <Alert>
          {t.errors.heavy}{" "}
          <a href="/conta/assinatura" className="font-medium underline">{t.seePlans}</a>
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field label={f.category}>
          <Select name="category" value={category} onChange={(e) => setCategory(e.target.value)}>
            {categories.map((c) => (
              <option key={c} value={c}>
                {t.categories[c]}
                {(planSpecialties ? !planSpecialties.includes(SPECIALTY_OF_CATEGORY[c]) : !allowHeavy && isHeavy(c)) ? ` · ${t.heavyOnly}` : ""}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={f.make} hint={fe.make ? t.errors.make : undefined}>
          <Input name="make" list="makes" placeholder={f.makePh} defaultValue={vehicle?.make ?? prefill?.make} maxLength={40} required aria-invalid={fe.make} autoComplete="off" />
          <datalist id="makes">
            {commonMakes.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
        </Field>
        <Field label={f.model} hint={fe.model ? t.errors.model : undefined}>
          <Input name="model" placeholder={f.modelPh} defaultValue={vehicle?.model ?? prefill?.model} maxLength={60} required aria-invalid={fe.model} />
        </Field>
        <Field label={f.year} hint={fe.year ? t.errors.year : undefined}>
          <Input name="year" type="number" inputMode="numeric" min={1950} max={maxYear} defaultValue={vehicle?.year ?? prefill?.year} required aria-invalid={fe.year} />
        </Field>
        <Field label={f.engine} optional={f.optional}>
          <Input name="engine" placeholder={f.enginePh} defaultValue={vehicle?.engine ?? prefill?.engine ?? ""} maxLength={40} />
        </Field>
        <Field label={f.fuel} hint={fe.fuel ? t.errors.fuel : undefined}>
          <Select name="fuel" defaultValue={vehicle?.fuel ?? ""} required aria-invalid={fe.fuel}>
            <option value="" disabled>
              —
            </option>
            {fuelTypes.map((fuel) => (
              <option key={fuel} value={fuel}>
                {t.fuels[fuel]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={usesHours(category) ? `${f.hours} (${t.hoursUnit})` : `${f.mileage} (${t.km})`} hint={fe.mileage ? t.errors.mileage : undefined}>
          <Input name="mileage" inputMode="numeric" defaultValue={vehicle?.mileage ?? ""} required aria-invalid={fe.mileage} />
        </Field>
        <Field label={f.plate} optional={f.optional} hint={fe.plate ? t.errors.plate : undefined}>
          <Input name="plate" defaultValue={vehicle?.plate ?? ""} maxLength={12} className="uppercase" aria-invalid={fe.plate} autoComplete="off" />
        </Field>
      </div>

      <div className="flex flex-col-reverse gap-3 border-t border-mist-200 pt-6 sm:flex-row sm:justify-end">
        <ButtonLink href={vehicle ? `/garagem/${vehicle.id}` : conversationId ? `/assistente/${conversationId}` : "/garagem"} variant="ghost">
          {common.cancel}
        </ButtonLink>
        <SubmitButton pendingLabel={common.saving}>{common.save}</SubmitButton>
      </div>
    </form>
  );
}
