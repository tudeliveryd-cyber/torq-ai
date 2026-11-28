"use client";

import { useActionState, useState } from "react";
import clsx from "clsx";
import { Bike, Car, Check, Tractor, Truck, type LucideIcon } from "lucide-react";
import { updateSpecialties, type SpecialtiesState } from "@/app/actions/account";
import { updateMemberSpecialties, updateWorkshopSpecialties } from "@/app/actions/workshop";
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
export function SpecialtiesForm({
  t,
  initial,
  planHasHeavy,
  kind = "account",
  memberId,
  inherit,
  compact,
}: {
  t: SpecialtiesText;
  initial: Specialty[];
  planHasHeavy: boolean;
  /** account = a conta; workshop = a oficina (responsável); member = um funcionário (responsável). */
  kind?: "account" | "workshop" | "member";
  memberId?: string;
  /** Só para membros: rótulos e estado inicial do "segue a oficina". */
  inherit?: { label: string; custom: string; on: boolean; summary: string };
  compact?: boolean;
}) {
  const fn = kind === "workshop" ? updateWorkshopSpecialties : kind === "member" ? updateMemberSpecialties : updateSpecialties;
  const [state, action] = useActionState<SpecialtiesState, FormData>(fn, {});
  const [specs, setSpecs] = useState<Specialty[]>(initial);
  const [follow, setFollow] = useState<boolean>(Boolean(inherit?.on));
  return (
    <form action={action} className="space-y-4" data-testid={kind === "account" ? "specialties-form" : kind === "workshop" ? "ws-specialties-form" : `member-specialties-${memberId}`}>
      {memberId && <input type="hidden" name="memberId" value={memberId} />}
      {inherit && (
        <div className="flex gap-2" role="radiogroup">
          {[true, false].map((v) => (
            <label key={String(v)} className={clsx("tap cursor-pointer rounded-lg border px-3 py-2 text-sm", follow === v ? "border-brand bg-brand-soft/60 font-semibold" : "border-mist-200")}>
              <input type="radio" name="inherit" value={v ? "1" : "0"} checked={follow === v} onChange={() => setFollow(v)} className="sr-only" />
              {v ? inherit.label : inherit.custom}
            </label>
          ))}
        </div>
      )}
      {inherit && follow && <p className="text-xs text-graphite-500">{inherit.summary}</p>}
      {state.error && <Alert>{state.error === "required" ? t.required : t.generic}</Alert>}
      {state.ok && <Alert tone="success">{t.saved}</Alert>}
      {!(inherit && follow) && (
      <div className={clsx("grid gap-3", compact ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-2")}>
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
              {!compact && <span className="mt-0.5 block text-xs leading-snug text-graphite-500">{t.hints[value]}</span>}
            </label>
          );
        })}
      </div>
      )}
      {!(inherit && follow) && segmentFor(specs) === "heavy" && !planHasHeavy && <p className="text-xs font-medium text-brand" data-testid="specialties-heavy-note">{t.heavyNote}</p>}
      <SubmitButton>{t.save}</SubmitButton>
    </form>
  );
}
