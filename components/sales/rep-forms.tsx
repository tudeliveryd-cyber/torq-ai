"use client";

import clsx from "clsx";
import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, Check } from "lucide-react";
import { reportVisit, rescheduleVisit, type RepState } from "@/app/actions/sales-rep";
import { Alert, Field, Input, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";

const area = "block w-full rounded-lg border border-mist-200 bg-white px-3.5 py-3 text-[16px] focus:border-brand focus:outline-none";

function Seg<T extends string>({ name, value, onChange, options }: { name: string; value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return (
    <div className="grid gap-1 rounded-xl bg-mist-200/70 p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0,1fr))` }} role="radiogroup">
      <input type="hidden" name={name} value={value} />
      {options.map(([v, l]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)} className={clsx("min-h-[44px] rounded-lg px-1 text-[13px] font-semibold", value === v ? "bg-white text-graphite shadow-[0_1px_2px_rgba(16,24,40,.08)]" : "text-graphite-600")} data-testid={`${name}-${v}`}>
          {l}
        </button>
      ))}
    </div>
  );
}

/** Registrar como foi a visita e, se quiser, agendar o próximo contato. */
export function ReportForm({ token, visit, defaults, minDate }: { token: string; visit: string; defaults?: { interest?: string | null; notes?: string | null }; minDate: string }) {
  const router = useRouter();
  const [outcome, setOutcome] = useState<"done" | "not_done">("done");
  const [interest, setInterest] = useState<string>(defaults?.interest ?? "");
  const [follow, setFollow] = useState(false);
  const [kind, setKind] = useState<"visit" | "call" | "whatsapp">("visit");
  const [state, action] = useActionState<RepState, FormData>(async (p, fd) => {
    const r = await reportVisit(p, fd);
    if (r.ok) router.refresh();
    return r;
  }, {});
  return (
    <form action={action} className="space-y-4" data-testid="report-form">
      <input type="hidden" name="t" value={token} />
      <input type="hidden" name="visit" value={visit} />
      <Seg name="outcome" value={outcome} onChange={setOutcome} options={[["done", "Realizada"], ["not_done", "No se pudo"]]} />
      {outcome === "done" && (
        <div>
          <p className="mb-1.5 text-sm font-medium">¿Mostró interés?</p>
          <input type="hidden" name="interest" value={interest} />
          <div className="grid grid-cols-2 gap-2">
            {([["high", "Mucho"], ["medium", "Algo"], ["low", "Poco"], ["none", "Ninguno"]] as const).map(([v, l]) => (
              <button key={v} type="button" onClick={() => setInterest(v)} className={clsx("min-h-[44px] rounded-lg border text-[14px] font-medium", interest === v ? "border-brand bg-brand-soft/70 text-graphite" : "border-mist-200 bg-white text-graphite-600")} data-testid={`interest-${v}`}>
                {l}
              </button>
            ))}
          </div>
        </div>
      )}
      <Field label={outcome === "done" ? "¿Cómo fue la conversación?" : "¿Qué pasó?"}>
        <textarea name="result_notes" rows={4} maxLength={2000} defaultValue={defaults?.notes ?? ""} className={area} placeholder={outcome === "done" ? "Ej.: le gustó el presupuesto por WhatsApp, quiere ver precios con el socio." : "Ej.: el dueño no estaba."} data-testid="result-notes" />
      </Field>

      <label className={clsx("flex min-h-[52px] cursor-pointer items-center gap-3 rounded-xl border px-4", follow ? "border-brand bg-brand-soft/50" : "border-mist-200 bg-white")}>
        <input type="checkbox" name="follow" checked={follow} onChange={(e) => setFollow(e.target.checked)} className="h-5 w-5 accent-brand" data-testid="follow-toggle" />
        <CalendarPlus className="h-5 w-5 text-graphite-600" strokeWidth={1.75} aria-hidden="true" />
        <span className="text-[15px] font-semibold">Agendar nuevo contacto</span>
      </label>
      {follow && (
        <div className="space-y-3 rounded-xl border border-mist-200 bg-white p-4" data-testid="follow-fields">
          <Seg name="follow_kind" value={kind} onChange={setKind} options={[["visit", "Visita"], ["call", "Llamada"], ["whatsapp", "WhatsApp"]]} />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Fecha"><Input type="date" name="follow_date" min={minDate} required data-testid="follow-date" /></Field>
            <Field label="Hora"><Input type="time" name="follow_time" required data-testid="follow-time" /></Field>
          </div>
          <Field label="Motivo del próximo contacto">
            <textarea name="follow_reason" rows={2} maxLength={1000} className={area} placeholder="Ej.: mostrar el plan con el socio y cerrar." data-testid="follow-reason" />
          </Field>
        </div>
      )}
      {state.error && <Alert>{state.error}</Alert>}
      {state.ok && <Alert tone="success">{state.message}</Alert>}
      <SubmitButton className="w-full" data-testid="report-submit">
        <Check className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
        Guardar
      </SubmitButton>
    </form>
  );
}

/** Reprogramar (o cliente mudou a data). */
export function RescheduleForm({ token, visit, date, time, minDate }: { token: string; visit: string; date: string; time: string; minDate: string }) {
  const router = useRouter();
  const [state, action] = useActionState<RepState, FormData>(async (p, fd) => {
    const r = await rescheduleVisit(p, fd);
    if (r.ok) router.refresh();
    return r;
  }, {});
  return (
    <form action={action} className="space-y-3" data-testid="reschedule-form">
      <input type="hidden" name="t" value={token} />
      <input type="hidden" name="visit" value={visit} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Nueva fecha"><Input type="date" name="date" min={minDate} defaultValue={date} required data-testid="resched-date" /></Field>
        <Field label="Hora"><Input type="time" name="time" defaultValue={time} required data-testid="resched-time" /></Field>
      </div>
      <Field label="Motivo (opcional)">
        <Select name="reason" defaultValue="">
          <option value="">—</option>
          <option>El cliente pidió cambiar la fecha</option>
          <option>El cliente no estaba</option>
          <option>Imprevisto del vendedor</option>
        </Select>
      </Field>
      {state.error && <Alert>{state.error}</Alert>}
      {state.ok && <Alert tone="success">{state.message}</Alert>}
      <SubmitButton variant="secondary" className="w-full" data-testid="resched-submit">Reprogramar</SubmitButton>
    </form>
  );
}
