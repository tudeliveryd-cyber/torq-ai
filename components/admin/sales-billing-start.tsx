"use client";

import { useState } from "react";
import { Field, Input, Select } from "@/components/ui/field";
import { closingPlan, extraLabel } from "@/lib/closing";

const br = (d: string) => d.split("-").reverse().join("/");
const gs = (n: number) => `Gs. ${Math.round(n).toLocaleString("es-PY")}`;

/**
 * Começo da cobrança no Criar acesso: hoje o vendedor cobra a mensalidade e marca o dia que o cliente quer;
 * os dias a mais (ou a menos) vão junto com a 1ª mensalidade. Ou grátis até o 1º vencimento.
 * Manda first_due e, quando cobrou hoje, paid_now e first_extra.
 */
const plusDays = (d: string, n: number) => { const t = new Date(`${d}T12:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };

export function BillingStart({ today, amount, defaultDue }: { today: string; amount: number; defaultDue: string }) {
  const [mode, setMode] = useState<"paid" | "free" | "trial">("paid");
  const [trialDays, setTrialDays] = useState(7);
  const [day, setDay] = useState(Math.min(28, Number(today.slice(8, 10))));
  const [override, setOverride] = useState<string | null>(null);
  const c = closingPlan(today, day, amount);
  const paidNow = override ?? (amount ? String(amount) : "");
  return (
    <div className="space-y-3 rounded-lg border border-mist-200 p-3 sm:col-span-2" data-testid="billing-start">
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Como começa a cobrança">
        {([["paid", "Cobrei a mensalidade hoje"], ["free", "Grátis até o 1º vencimento"], ["trial", "Em teste (sem cobrança)"]] as const).map(([k, l]) => (
          <button key={k} type="button" role="radio" aria-checked={mode === k} onClick={() => setMode(k)} data-testid={`billing-mode-${k}`}
            className={`h-9 rounded-lg border px-3 text-sm ${mode === k ? "border-brand bg-brand text-white" : "border-mist-200"}`}>{l}</button>
        ))}
      </div>
      <input type="hidden" name="bill_mode" value={mode} />
      {mode === "paid" ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Dia de vencimento" hint="O dia que fica melhor para o cliente. Depois vence sempre nesse dia.">
            <Select value={day} onChange={(e) => { setDay(Number(e.target.value)); setOverride(null); }} data-testid="billing-day">
              {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>Dia {d}</option>)}
            </Select>
          </Field>
          <Field label="Cobrado hoje (Gs.)" hint="A mensalidade. Pode mudar se cobrou outro valor.">
            <Input name="paid_now" inputMode="numeric" value={paidNow} onChange={(e) => setOverride(e.target.value.replace(/\D/g, ""))} data-testid="billing-paid-now" />
          </Field>
          <input type="hidden" name="first_due" value={c.firstDue} />
          <input type="hidden" name="first_extra" value={c.extra} />
          <p className="text-sm sm:col-span-2" data-testid="billing-summary">
            Hoje: <b>{gs(Number(paidNow) || 0)}</b>. No 1º vencimento, <b>{br(c.firstDue)}</b>: <b>{gs(c.firstCharge)}</b>
            {c.extraDays ? ` (mensalidade ${extraLabel(c.extraDays)}, ${c.extra >= 0 ? "+" : "−"} ${gs(Math.abs(c.extra))})` : " (só a mensalidade)"}. Depois, {gs(amount)} todo dia {day}.
          </p>
        </div>
      ) : mode === "trial" ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Dias de teste" hint="Fica fora da cobrança até você terminar o teste em Clientes.">
            <Select value={trialDays} onChange={(e) => setTrialDays(Number(e.target.value))} data-testid="billing-trial-days">
              {[3, 5, 7, 10, 15, 30].map((d) => <option key={d} value={d}>{d} dias</option>)}
            </Select>
          </Field>
          <input type="hidden" name="first_due" value={plusDays(today, trialDays)} />
          <p className="text-sm sm:col-span-2" data-testid="billing-trial-summary">
            Em teste até <b>{br(plusDays(today, trialDays))}</b>, sem cobrança. Quando terminar, em Clientes toque em <b>Terminar teste</b> e coloque o valor: a 1ª mensalidade é cobrada no dia e a 2ª vence 30 dias depois.
          </p>
        </div>
      ) : (
        <Field label="Primeiro vencimento" hint="Até esse dia é grátis. Depois vence todo mês nesse dia.">
          <Input name="first_due" type="date" required defaultValue={defaultDue} min={today} data-testid="billing-first-due" />
        </Field>
      )}
    </div>
  );
}
