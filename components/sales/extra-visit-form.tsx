"use client";

import { keepForm } from "@/lib/use-keep-form";
import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Field, Input, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { saveExtraVisit } from "@/app/actions/sales";
import { createRepExtra } from "@/app/actions/sales-rep";
import { repMsg } from "@/lib/rep-messages";

type Opt = { id: string; name: string };
const area = "block w-full rounded-lg border border-mist-200 bg-white px-3.5 py-3 text-[16px] focus:border-brand focus:outline-none";

const TXT = {
  pt: {
    rep: "Vendedor responsável", choose: "Escolha", company: "Cliente", newCompany: "Cliente novo (ainda não está no funil)", business: "Estabelecimento",
    contact: "Contato (nome)", phone: "Telefone / WhatsApp", city: "Cidade", kind: "Tipo de atendimento", date: "Data", time: "Hora",
    products: "Sistemas apresentados", notes: "O que foi feito", notesPh: "Ex.: o dono passou na loja, mostramos o TORQ AI e ficou de pensar.",
    amount: "Valor (Gs.), se houve venda", amountHint: "Opcional. Para concretar a venda no funil, use Abrir negócio depois.",
    obs: "Observações (opcional)", save: "Registrar visita extra",
    kinds: [["visit", "Visita"], ["call", "Ligação"], ["whatsapp", "WhatsApp"], ["install", "Instalação"]] as [string, string][],
  },
  es: {
    rep: "", choose: "Elija", company: "Cliente", newCompany: "Cliente nuevo", business: "Empresa",
    contact: "Contacto (nombre)", phone: "Teléfono / WhatsApp", city: "Ciudad", kind: "Tipo de atención", date: "Fecha", time: "Hora",
    products: "Sistemas presentados", notes: "¿Qué se hizo?", notesPh: "Ej.: el dueño pasó por el local, le mostré TORQ AI y lo va a pensar.",
    amount: "Valor (Gs.), si hubo venta", amountHint: "Opcional.",
    obs: "Observaciones (opcional)", save: "Registrar visita extra",
    kinds: [["visit", "Visita"], ["call", "Llamada"], ["whatsapp", "WhatsApp"]] as [string, string][],
  },
} as const;

/**
 * Registrar uma visita extra: atendimento feito sem agendamento.
 * `token` presente = vendedor pelo link (espanhol); senão, escritório (português).
 */
export function ExtraVisitForm({
  token, reps = [], deals, products, today, now, defaults, repLang,
}: { token?: string; reps?: Opt[]; deals: Opt[]; products: Opt[]; today: string; now: string; defaults?: { rep_id?: string; deal_id?: string }; repLang?: "es" | "pt" }) {
  // Vendedor pelo link: espanhol ou português (o que ele escolheu); escritório: português
  const lang = token ? (repLang ?? "es") : "pt";
  const t = TXT[lang];
  const router = useRouter();
  const [deal, setDeal] = useState(defaults?.deal_id ?? "");
  const [state, action, busy] = useActionState<{ ok?: boolean; error?: string; message?: string }, FormData>(async (p, fd) => {
    if (token) {
      const r = await createRepExtra(p, fd);
      if (r.ok && r.newVisitId) router.replace(`/v/${token}/${r.newVisitId}`);
      return r;
    }
    const r = await saveExtraVisit(p, fd);
    if (r.ok && r.visitId) router.replace(`/comercial/visita/${r.visitId}`);
    return r;
  }, {});
  return (
    <form onSubmit={keepForm(action)} className="grid gap-4 sm:grid-cols-2" data-testid="extra-form">
      {token && <input type="hidden" name="t" value={token} />}
      {token && <input type="hidden" name="lg" value={lang} />}
      {!token && (
        <Field label={t.rep}>
          <Select name="rep_id" defaultValue={defaults?.rep_id ?? ""} required data-testid="extra-rep">
            <option value="" disabled>{t.choose}</option>
            {reps.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </Select>
        </Field>
      )}
      <Field label={t.company}>
        <Select name="deal_id" value={deal} onChange={(e) => setDeal(e.target.value)} data-testid="extra-deal">
          <option value="">{t.newCompany}</option>
          {deals.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </Select>
      </Field>
      {!deal && (
        <>
          <Field label={t.business}><Input name="business_name" required minLength={2} maxLength={160} data-testid="extra-business" /></Field>
          <Field label={t.contact}><Input name="contact_name" maxLength={120} /></Field>
          <Field label={t.phone}><Input name="contact_phone" type="tel" maxLength={30} /></Field>
          <Field label={t.city}><Input name="city" maxLength={80} defaultValue={token ? "Santa Rita" : undefined} /></Field>
        </>
      )}
      <Field label={t.kind}>
        <Select name="kind" defaultValue="visit">
          {t.kinds.filter(([k]) => !token || k !== "install").map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </Select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t.date}><Input type="date" name="date" max={today} defaultValue={today} required data-testid="extra-date" /></Field>
        <Field label={t.time}><Input type="time" name="time" defaultValue={now} required data-testid="extra-time" /></Field>
      </div>
      {products.length > 0 && (
        <fieldset className="sm:col-span-2">
          <legend className="text-sm font-medium">{t.products}</legend>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {products.map((p) => (
              <label key={p.id} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-mist-200 bg-white px-3 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand-soft/60">
                <input type="checkbox" name="product_ids" value={p.id} className="h-4 w-4 accent-brand" /> {p.name}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div className="sm:col-span-2">
        <Field label={t.notes}>
          <textarea name="result_notes" rows={3} maxLength={2000} required className={area} placeholder={t.notesPh} data-testid="extra-notes" />
        </Field>
      </div>
      <Field label={t.amount} hint={t.amountHint}>
        <Input name="amount" inputMode="numeric" maxLength={18} placeholder="0" data-testid="extra-amount" />
      </Field>
      <Field label={t.obs}>
        <Input name="observations" maxLength={1000} data-testid="extra-obs" />
      </Field>
      {state.error && <div className="sm:col-span-2"><Alert>{token ? repMsg(lang, state.error) : state.error}</Alert></div>}
      <div className="sm:col-span-2"><SubmitButton disabled={busy} data-testid="extra-save">{t.save}</SubmitButton></div>
    </form>
  );
}
