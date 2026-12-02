"use client";

import { keepForm } from "@/lib/use-keep-form";
import clsx from "clsx";
import { useActionState, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { FollowFields, StageFields, stageNeedsFollow } from "@/components/sales/stage-fields";
import type { Stage } from "@/lib/sales";
import { createRepVisit, reportVisit, rescheduleVisit, type RepState } from "@/app/actions/sales-rep";
import { Alert, Field, Input, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { repMsg } from "@/lib/rep-messages";

type L = "es" | "pt";
const tt = (lang: L) => (es: string, pt: string) => (lang === "pt" ? pt : es);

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
export function ReportForm({
  token, visit, defaults, minDate, dealStage, products, install, lang = "es",
}: { token: string; visit: string; defaults?: { interest?: string | null; notes?: string | null }; minDate: string; dealStage?: Stage | null; products: { id: string; name: string }[]; install?: boolean; lang?: L }) {
  const router = useRouter();
  const t = tt(lang);
  const [outcome, setOutcome] = useState<"done" | "not_done">("done");
  const [interest, setInterest] = useState<string>(defaults?.interest ?? "");
  const [follow, setFollow] = useState(false);
  const start: Stage = dealStage && dealStage !== "new" ? dealStage : "visited";
  const [stage, setStage] = useState<Stage>(start);
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action, busy] = useActionState<RepState, FormData>(async (p, fd) => {
    const r = await reportVisit(p, fd);
    if (r.ok) {
      // Guardado: limpa o retorno para não criar outro sem querer
      setFollow(false);
      formRef.current?.reset();
      router.refresh();
    }
    return r;
  }, {});
  return (
    <form ref={formRef} onSubmit={keepForm(action)} className="space-y-4" data-testid="report-form">
      <input type="hidden" name="t" value={token} />
      <input type="hidden" name="lg" value={lang} />
      <input type="hidden" name="visit" value={visit} />
      <Seg name="outcome" value={outcome} onChange={setOutcome} options={install ? [["done", t("Instalada", "Instalada")], ["not_done", t("No se pudo", "Não deu")]] : [["done", t("Realizada", "Realizada")], ["not_done", t("No se pudo", "Não deu")]]} />
      {outcome === "done" && !install && (
        <div>
          <p className="mb-1.5 text-sm font-medium">{t("¿Mostró interés?", "Mostrou interesse?")}</p>
          <input type="hidden" name="interest" value={interest} />
          <div className="grid grid-cols-2 gap-2">
            {([["high", t("Mucho", "Muito")], ["medium", t("Algo", "Algum")], ["low", t("Poco", "Pouco")], ["none", t("Ninguno", "Nenhum")]] as const).map(([v, l]) => (
              <button key={v} type="button" onClick={() => setInterest(v)} className={clsx("min-h-[44px] rounded-lg border text-[14px] font-medium", interest === v ? "border-brand bg-brand-soft/70 text-graphite" : "border-mist-200 bg-white text-graphite-600")} data-testid={`interest-${v}`}>
                {l}
              </button>
            ))}
          </div>
        </div>
      )}
      <Field label={install ? (outcome === "done" ? t("¿Qué se instaló y cómo quedó?", "O que foi instalado e como ficou?") : t("¿Qué pasó?", "O que aconteceu?")) : outcome === "done" ? t("¿Cómo fue la conversación?", "Como foi a conversa?") : t("¿Qué pasó?", "O que aconteceu?")}>
        <textarea name="result_notes" rows={4} maxLength={2000} defaultValue={defaults?.notes ?? ""} className={area} placeholder={install ? (outcome === "done" ? t("Ej.: sistema instalado en 2 celulares, capacitamos al dueño y a la cajera.", "Ex.: sistema instalado em 2 celulares, treinamos o dono e a caixa.") : t("Ej.: faltaba internet en el local.", "Ex.: faltava internet no local.")) : outcome === "done" ? t("Ej.: le gustó el presupuesto por WhatsApp, quiere ver precios con el socio.", "Ex.: gostou do orçamento pelo WhatsApp, quer ver preços com o sócio.") : t("Ej.: el dueño no estaba.", "Ex.: o dono não estava.")} data-testid="result-notes" />
      </Field>

      {outcome === "done" && !install && (
        <div className="grid grid-cols-2 gap-2">
          <label className="flex min-h-[48px] cursor-pointer items-center gap-2.5 rounded-lg border border-mist-200 bg-white px-3 text-[14px] has-[:checked]:border-brand has-[:checked]:bg-brand-soft/50">
            <input type="checkbox" name="did_demo" className="h-5 w-5 accent-brand" data-testid="did-demo" /> {t("Hizo demostración", "Fez demonstração")}
          </label>
          <label className="flex min-h-[48px] cursor-pointer items-center gap-2.5 rounded-lg border border-mist-200 bg-white px-3 text-[14px] has-[:checked]:border-brand has-[:checked]:bg-brand-soft/50">
            <input type="checkbox" name="sent_proposal" className="h-5 w-5 accent-brand" data-testid="sent-proposal" /> {t("Envió propuesta", "Enviou proposta")}
          </label>
        </div>
      )}
      {outcome === "done" && dealStage && !install && <StageFields lang={lang} current={dealStage} stage={stage} onStage={(v) => { setStage(v); if (stageNeedsFollow(v)) setFollow(true); }} products={products} />}

      <FollowFields lang={lang} minDate={minDate} open={follow} onOpen={setFollow} required={outcome === "done" && !!dealStage && !install && stageNeedsFollow(stage)} />
      {state.error && <Alert>{repMsg(lang, state.error)}</Alert>}
      {state.ok && <Alert tone="success">{repMsg(lang, state.message)}</Alert>}
      <SubmitButton disabled={busy} className="w-full" data-testid="report-submit">
        <Check className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
        {t("Guardar", "Salvar")}
      </SubmitButton>
    </form>
  );
}

/** Reprogramar (o cliente mudou a data). */
export function RescheduleForm({ token, visit, date, time, minDate, lang = "es" }: { token: string; visit: string; date: string; time: string; minDate: string; lang?: L }) {
  const router = useRouter();
  const t = tt(lang);
  const [state, action, busy] = useActionState<RepState, FormData>(async (p, fd) => {
    const r = await rescheduleVisit(p, fd);
    if (r.ok) router.refresh();
    return r;
  }, {});
  return (
    <form onSubmit={keepForm(action)} className="space-y-3" data-testid="reschedule-form">
      <input type="hidden" name="t" value={token} />
      <input type="hidden" name="visit" value={visit} />
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("Nueva fecha", "Nova data")}><Input type="date" name="date" min={minDate} defaultValue={date} required data-testid="resched-date" /></Field>
        <Field label={t("Hora", "Hora")}><Input type="time" name="time" defaultValue={time} required data-testid="resched-time" /></Field>
      </div>
      <Field label={t("Motivo (opcional)", "Motivo (opcional)")}>
        <Select name="reason" defaultValue="">
          <option value="">—</option>
          <option>{t("El cliente pidió cambiar la fecha", "O cliente pediu para mudar a data")}</option>
          <option>{t("El cliente no estaba", "O cliente não estava")}</option>
          <option>{t("Imprevisto del vendedor", "Imprevisto do vendedor")}</option>
        </Select>
      </Field>
      {state.error && <Alert>{repMsg(lang, state.error)}</Alert>}
      {state.ok && <Alert tone="success">{repMsg(lang, state.message)}</Alert>}
      <SubmitButton disabled={busy} variant="secondary" className="w-full" data-testid="resched-submit">{t("Reprogramar", "Reagendar")}</SubmitButton>
    </form>
  );
}

/** Nueva visita agendada por el propio vendedor. */
export function NewVisitForm({ token, minDate, products, lang = "es" }: { token: string; minDate: string; products: { id: string; name: string }[]; lang?: L }) {
  const router = useRouter();
  const t = tt(lang);
  const [kind, setKind] = useState<"visit" | "call" | "whatsapp">("visit");
  const [state, action, busy] = useActionState<RepState, FormData>(async (p, fd) => {
    const r = await createRepVisit(p, fd);
    if (r.ok && r.newVisitId) router.replace(`/v/${token}/${r.newVisitId}`);
    return r;
  }, {});
  return (
    <form onSubmit={keepForm(action)} className="space-y-4" data-testid="new-visit-form">
      <input type="hidden" name="t" value={token} />
      <input type="hidden" name="lg" value={lang} />
      <Seg name="kind" value={kind} onChange={setKind} options={[["visit", t("Visita", "Visita")], ["call", t("Llamada", "Ligação")], ["whatsapp", "WhatsApp"]]} />
      <Field label={t("Empresa", "Empresa")}><Input name="business_name" required minLength={2} maxLength={160} data-testid="nv-business" /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("Fecha", "Data")}><Input type="date" name="date" min={minDate} defaultValue={minDate} required data-testid="nv-date" /></Field>
        <Field label={t("Hora", "Hora")}><Input type="time" name="time" defaultValue="09:00" required data-testid="nv-time" /></Field>
      </div>
      <Field label={t("Contacto (nombre)", "Contato (nome)")}><Input name="contact_name" maxLength={120} /></Field>
      <Field label={t("Teléfono / WhatsApp", "Telefone / WhatsApp")}><Input name="contact_phone" type="tel" maxLength={30} /></Field>
      <Field label={t("Dirección", "Endereço")}><Input name="address" maxLength={240} /></Field>
      <Field label={t("Ciudad", "Cidade")}><Input name="city" maxLength={80} defaultValue="Santa Rita" /></Field>
      <Field label={t("Link del mapa (opcional)", "Link do mapa (opcional)")}><Input name="maps_url" type="url" maxLength={500} placeholder="https://maps.app.goo.gl/..." /></Field>
      {products.length > 0 && (
        <fieldset>
          <legend className="text-sm font-medium">{t("¿Qué va a presentar?", "O que vai apresentar?")}</legend>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {products.map((p) => (
              <label key={p.id} className="flex min-h-[48px] cursor-pointer items-center gap-2.5 rounded-lg border border-mist-200 bg-white px-3 text-[14px] has-[:checked]:border-brand has-[:checked]:bg-brand-soft/50">
                <input type="checkbox" name="product_ids" value={p.id} className="h-5 w-5 accent-brand" /> {p.name}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <Field label={t("Observaciones (opcional)", "Observações (opcional)")}>
        <textarea name="instructions" rows={2} maxLength={1000} className={area} placeholder={t("Ej.: el dueño atiende a la tarde.", "Ex.: o dono atende à tarde.")} />
      </Field>
      {state.error && <Alert>{repMsg(lang, state.error)}</Alert>}
      <SubmitButton disabled={busy} className="w-full" data-testid="nv-submit">{t("Agendar visita", "Agendar visita")}</SubmitButton>
    </form>
  );
}
