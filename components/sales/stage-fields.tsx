"use client";

import clsx from "clsx";
import { useState } from "react";
import { BadgeCheck, CalendarPlus } from "lucide-react";
import { Field, Input } from "@/components/ui/field";
import { STAGE, STAGE_HINT } from "@/lib/sales-labels";
import type { Stage } from "@/lib/sales";

const area = "block w-full rounded-lg border border-mist-200 bg-white px-3.5 py-3 text-[16px] focus:border-brand focus:outline-none";
type L = "pt" | "es";

const TX = {
  pt: {
    stage: "Etapa do negócio", product: "Sistema contratado", plan: "Plano contratado", amount: "Valor da venda (Gs.)", due: "Dia do vencimento",
    confirm: "Contratação confirmada", confirmHint: "O cliente aceitou e confirmou a contratação (assinou, pagou ou deu o aceite final). Demonstração, interesse ou proposta enviada não são venda.",
    lost: "Motivo da perda", lostPh: "Ex.: achou caro, já usa outro sistema, fechou a empresa.",
    note: "Observações", notePh: "Ex.: vai conversar com o sócio e responde na semana que vem.",
    follow: "Agendar retorno", kind: ["Visita", "Ligação", "WhatsApp"], date: "Data", time: "Hora", reason: "Motivo do retorno", reasonPh: "Ex.: voltar com a proposta do plano anual.",
    q: ["Em 1 semana", "Em 15 dias", "Próximo mês"], months: "ou no mês", choose: "Escolha",
    needFollow: "Esta etapa precisa de uma data de retorno.",
    inst: "Agendar a instalação", instHint: "Fica na agenda como Instalação, com dia e hora.", instNotes: "O que instalar / observações", instPh: "Ex.: instalar o sistema no computador do caixa e treinar 2 pessoas.",
  },
  es: {
    stage: "Etapa del negocio", product: "Sistema contratado", plan: "Plan contratado", amount: "Valor de la venta (Gs.)", due: "Día de vencimiento",
    confirm: "Contratación confirmada", confirmHint: "El cliente aceptó y confirmó la contratación (firmó, pagó o dio el sí final). Demostración, interés o propuesta enviada no son venta.",
    lost: "Motivo por el que no contrató", lostPh: "Ej.: le pareció caro, ya usa otro sistema, cerró la empresa.",
    note: "Observaciones", notePh: "Ej.: lo va a conversar con el socio y responde la semana que viene.",
    follow: "Agendar nuevo contacto", kind: ["Visita", "Llamada", "WhatsApp"], date: "Fecha", time: "Hora", reason: "Motivo del próximo contacto", reasonPh: "Ej.: mostrar el plan con el socio y cerrar.",
    q: ["En 1 semana", "En 15 días", "Próximo mes"], months: "o en el mes", choose: "Elegir",
    needFollow: "Esta etapa necesita una fecha de retorno.",
    inst: "Agendar la instalación", instHint: "Queda en la agenda como Instalación, con día y hora.", instNotes: "Qué instalar / observaciones", instPh: "Ej.: instalar el sistema en la computadora de la caja y capacitar a 2 personas.",
  },
};

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** Primeiro dia útil (segunda a sexta) a partir de uma data. */
const weekday = (d: Date) => {
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  return d;
};

/** Datas rápidas: semana que vem, 15 dias, próximo mês ou um mês específico (ex.: "volte em fevereiro"). */
export function FollowFields({ lang, minDate, open, onOpen, required, testPrefix = "follow" }: { lang: L; minDate: string; open: boolean; onOpen: (v: boolean) => void; required?: boolean; testPrefix?: string }) {
  const t = TX[lang];
  const [kind, setKind] = useState("visit");
  const [date, setDate] = useState("");
  const base = new Date(`${minDate}T12:00:00`);
  const plus = (days: number) => iso(weekday(new Date(base.getTime() + days * 864e5)));
  const nextMonth = () => iso(weekday(new Date(base.getFullYear(), base.getMonth() + 1, Math.min(base.getDate(), 28), 12)));
  const months = Array.from({ length: 6 }, (_, i) => new Date(base.getFullYear(), base.getMonth() + 2 + i, 1, 12));
  const fmtM = new Intl.DateTimeFormat(lang === "pt" ? "pt-BR" : "es-PY", { month: "long", year: "numeric" });
  return (
    <div className="space-y-3">
      <label className={clsx("flex min-h-[52px] cursor-pointer items-center gap-3 rounded-xl border px-4", open ? "border-brand bg-brand-soft/50" : "border-mist-200 bg-white")}>
        <input type="checkbox" name="follow" checked={open} onChange={(e) => onOpen(e.target.checked)} className="h-5 w-5 accent-brand" data-testid={`${testPrefix}-toggle`} />
        <CalendarPlus className="h-5 w-5 text-graphite-600" strokeWidth={1.75} aria-hidden="true" />
        <span className="text-[15px] font-semibold">{t.follow}</span>
      </label>
      {required && !open && <p className="text-sm text-amber-800">{t.needFollow}</p>}
      {open && (
        <div className="space-y-3 rounded-xl border border-mist-200 bg-white p-4" data-testid={`${testPrefix}-fields`}>
          <input type="hidden" name="follow_kind" value={kind} />
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-mist-200/70 p-1">
            {(["visit", "call", "whatsapp"] as const).map((k, i) => (
              <button key={k} type="button" onClick={() => setKind(k)} className={clsx("min-h-[42px] rounded-lg text-[13px] font-semibold", kind === k ? "bg-white text-graphite shadow-[0_1px_2px_rgba(16,24,40,.08)]" : "text-graphite-600")}>
                {t.kind[i]}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {[plus(7), plus(15), nextMonth()].map((d, i) => (
              <button key={i} type="button" onClick={() => setDate(d)} className={clsx("h-9 rounded-full border px-3 text-[13px] font-medium", date === d ? "border-brand bg-brand-soft/70" : "border-mist-200 bg-white text-graphite-600")} data-testid={`${testPrefix}-quick-${i}`}>
                {t.q[i]}
              </button>
            ))}
            <select
              aria-label={t.months}
              className="h-9 rounded-full border border-mist-200 bg-white px-3 text-[13px] capitalize text-graphite-600"
              value=""
              onChange={(e) => e.target.value && setDate(e.target.value)}
              data-testid={`${testPrefix}-month`}
            >
              <option value="">{t.months}…</option>
              {months.map((m) => (
                <option key={m.toISOString()} value={iso(weekday(new Date(m)))} className="capitalize">{fmtM.format(m)}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t.date}><Input type="date" name="follow_date" min={minDate} value={date} onChange={(e) => setDate(e.target.value)} required data-testid={`${testPrefix}-date`} /></Field>
            <Field label={t.time}><Input type="time" name="follow_time" defaultValue="09:00" required data-testid={`${testPrefix}-time`} /></Field>
          </div>
          <Field label={t.reason}>
            <textarea name="follow_reason" rows={2} maxLength={1000} className={area} placeholder={t.reasonPh} data-testid={`${testPrefix}-reason`} />
          </Field>
        </div>
      )}
    </div>
  );
}

/** Escolha da etapa do funil com os campos que cada etapa pede. */
export function StageFields({
  lang, current, stage, onStage, products, allowed,
}: { lang: L; current: Stage; stage: Stage; onStage: (s: Stage) => void; products: { id: string; name: string }[]; allowed?: Stage[] }) {
  const t = TX[lang];
  const list = (allowed ?? (["visited", "negotiating", "analysis", "follow_up", "won", "lost"] as Stage[]));
  return (
    <div className="space-y-3" data-testid="stage-fields">
      <input type="hidden" name="stage" value={stage} />
      <p className="text-sm font-medium">{t.stage}</p>
      <div className="grid grid-cols-2 gap-2">
        {list.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => onStage(s)}
            aria-pressed={stage === s}
            className={clsx(
              "min-h-[56px] rounded-lg border px-3 py-2 text-left",
              stage === s ? (s === "won" ? "border-emerald-600 bg-emerald-50" : s === "lost" ? "border-red-400 bg-red-50" : "border-brand bg-brand-soft/70") : "border-mist-200 bg-white",
            )}
            data-testid={`stage-${s}`}
          >
            <span className="block text-[14px] font-semibold">{STAGE[lang][s]}{s === current ? " ·" : ""}</span>
            <span className="block text-[12px] text-graphite-500">{STAGE_HINT[lang][s]}</span>
          </button>
        ))}
      </div>
      {stage === "won" && (
        <div className="space-y-3 rounded-xl border border-emerald-600/40 bg-emerald-50/60 p-4" data-testid="won-fields">
          <label className="flex cursor-pointer items-start gap-3">
            <input type="checkbox" name="confirmed" className="mt-0.5 h-5 w-5 accent-emerald-700" data-testid="won-confirm" />
            <span>
              <span className="flex items-center gap-1.5 text-[15px] font-semibold text-emerald-900"><BadgeCheck className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />{t.confirm}</span>
              <span className="mt-0.5 block text-[13px] text-emerald-900/80">{t.confirmHint}</span>
            </span>
          </label>
          <Field label={t.product}>
            <select name="product" defaultValue="" className="block h-12 w-full rounded-lg border border-mist-200 bg-white px-3 text-[16px]" data-testid="won-product">
              <option value="">{t.choose}</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t.plan}><Input name="plan" maxLength={120} data-testid="won-plan" /></Field>
            <Field label={t.amount}><Input name="amount" inputMode="numeric" maxLength={14} data-testid="won-amount" /></Field>
          </div>
          <Field label={t.due}><Input name="due_day" type="number" min={1} max={31} inputMode="numeric" data-testid="won-due" /></Field>
          <InstallFields lang={lang} />
        </div>
      )}
      {stage === "lost" && (
        <Field label={t.lost}>
          <textarea name="lost_reason" rows={2} maxLength={500} required className={area} placeholder={t.lostPh} data-testid="lost-reason" />
        </Field>
      )}
    </div>
  );
}

/** Agendar a instalação junto com a venda. */
function InstallFields({ lang }: { lang: L }) {
  const t = TX[lang];
  const [on, setOn] = useState(true);
  const [min] = useState(() => iso(new Date()));
  return (
    <div className="space-y-3 border-t border-emerald-700/20 pt-3" data-testid="install-fields">
      <label className="flex cursor-pointer items-start gap-3">
        <input type="checkbox" name="install" checked={on} onChange={(e) => setOn(e.target.checked)} className="mt-0.5 h-5 w-5 accent-emerald-700" data-testid="install-toggle" />
        <span>
          <span className="block text-[15px] font-semibold text-emerald-900">{t.inst}</span>
          <span className="block text-[13px] text-emerald-900/80">{t.instHint}</span>
        </span>
      </label>
      {on && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t.date}><Input type="date" name="install_date" min={min} required data-testid="install-date" /></Field>
            <Field label={t.time}><Input type="time" name="install_time" defaultValue="09:00" required data-testid="install-time" /></Field>
          </div>
          <Field label={t.instNotes}>
            <textarea name="install_notes" rows={2} maxLength={1000} className={area} placeholder={t.instPh} data-testid="install-notes" />
          </Field>
        </>
      )}
    </div>
  );
}

export const stageNeedsFollow = (s: Stage) => s === "analysis" || s === "follow_up";
export { TX as STAGE_TEXT };
