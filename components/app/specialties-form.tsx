"use client";

import { useActionState, useState } from "react";
import clsx from "clsx";
import { Bike, Car, Check, Tractor, Truck, type LucideIcon } from "lucide-react";
import { updateSpecialties, type SpecialtiesState } from "@/app/actions/account";
import { Alert } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { SPECIALTIES, segmentFor, type Specialty } from "@/lib/specialties";

const ICONS: Record<Specialty, LucideIcon> = { motos: Bike, carros: Car, caminhoes: Truck, maquinas: Tractor };

export interface SpecialtiesText {
  names: Record<string, string>;
  hints: Record<string, string>;
  save: string;
  saved: string;
  required: string;
  generic: string;
  heavyNote: string;
}

/** Escolha das especialidades da conta. Mostra o aviso do TORQ HEAVY quando o plano atual não inclui pesados. */
export function SpecialtiesForm({ t, initial, planHasHeavy }: { t: SpecialtiesText; initial: Specialty[]; planHasHeavy: boolean }) {
  const [state, action] = useActionState<SpecialtiesState, FormData>(updateSpecialties, {});
  const [specs, setSpecs] = useState<Specialty[]>(initial);
  return (
    <form action={action} className="space-y-4" data-testid="specialties-form">
      {state.error && <Alert>{state.error === "required" ? t.required : t.generic}</Alert>}
      {state.ok && <Alert tone="success">{t.saved}</Alert>}
      <div className="grid grid-cols-2 gap-3">
        {SPECIALTIES.map((value) => {
          const Icon = ICONS[value];
          const on = specs.includes(value);
          return (
            <label
              key={value}
              className={clsx(
                "relative cursor-pointer rounded-lg border p-3.5 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand/40",
                on ? "border-brand bg-brand-soft/60" : "border-mist-200 hover:border-graphite-500",
              )}
            >
              <input
                type="checkbox"
                name="specialties"
                value={value}
                checked={on}
                onChange={() => setSpecs((cur) => (cur.includes(value) ? cur.filter((x) => x !== value) : SPECIALTIES.filter((x) => x === value || cur.includes(x))))}
                className="sr-only"
              />
              {on && <Check className="absolute right-2.5 top-2.5 h-4 w-4 text-brand" strokeWidth={2.25} aria-hidden="true" />}
              <Icon className={clsx("h-5 w-5", on ? "text-brand" : "text-graphite-600")} strokeWidth={1.75} aria-hidden="true" />
              <span className="mt-2 block text-sm font-semibold">{t.names[value]}</span>
              <span className="mt-0.5 block text-xs leading-snug text-graphite-500">{t.hints[value]}</span>
            </label>
          );
        })}
      </div>
      {segmentFor(specs) === "heavy" && !planHasHeavy && <p className="text-xs font-medium text-brand" data-testid="specialties-heavy-note">{t.heavyNote}</p>}
      <SubmitButton>{t.save}</SubmitButton>
    </form>
  );
}
