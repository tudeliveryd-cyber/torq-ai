"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { Alert, Field, Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { CopyText } from "@/components/admin/copy-text";
import { checkPayLink, createPayLink } from "@/app/actions/sales-money";
import { waLink } from "@/lib/whatsapp";

type State = { ok?: boolean; error?: string; message?: string; link?: string; waText?: string; waPhone?: string };

/** Link de pagamento (Pagopar) do mês em aberto: gera, manda por WhatsApp e confere se pagaram. */
export function PayLinkBox({ clientId, monthLabel, doc, email, pending, configured }: {
  clientId: string; monthLabel: string; doc: string | null; email: string | null;
  pending: { id: string; link: string; created: string } | null; configured: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [state, action, busy] = useActionState<State, FormData>(async (p, fd) => {
    const r = await createPayLink(p, fd);
    if (r.ok) router.refresh();
    return r;
  }, {});
  const [checking, start] = useTransition();
  const [check, setCheck] = useState<State | null>(null);
  if (!configured) return <p className="text-xs text-graphite-500" data-testid="paylink-off">Link de pagamento: falta colocar as chaves do Pagopar na Vercel.</p>;
  return (
    <div className="space-y-2" data-testid="paylink">
      {pending && !state.link && (
        <div className="flex flex-wrap items-center gap-2 text-sm" data-testid="paylink-pending">
          <span className="text-graphite-600">Link de {monthLabel} enviado, esperando o pagamento.</span>
          <CopyText text={pending.link} label="Copiar link" />
          <button type="button" disabled={checking} onClick={() => start(async () => { const r = await checkPayLink(pending.id); setCheck(r); router.refresh(); })} className="h-9 rounded-lg px-2 text-sm text-graphite-600 underline" data-testid="paylink-check">
            {checking ? "..." : "Conferir pagamento"}
          </button>
          {check && <span className={check.error ? "text-xs text-red-700" : "text-xs text-graphite-600"} data-testid="paylink-check-msg">{check.error ?? check.message}</span>}
        </div>
      )}
      {!open && !state.link ? (
        <button type="button" onClick={() => setOpen(true)} className="inline-flex h-10 items-center rounded-lg border border-brand/40 px-3 text-sm font-medium text-brand" data-testid="paylink-open">
          {pending ? "Gerar link de novo" : `Link de pagamento ${monthLabel}`}
        </button>
      ) : !state.link && (
        <form action={action} className="grid gap-2 rounded-lg border border-mist-200 p-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end" data-testid="paylink-form">
          <input type="hidden" name="id" value={clientId} />
          <Field label="CI ou RUC de quem paga"><Input name="doc" required defaultValue={doc ?? ""} maxLength={20} inputMode="numeric" /></Field>
          <Field label="E-mail de quem paga"><Input name="email" type="email" required defaultValue={email ?? ""} maxLength={200} autoCapitalize="none" /></Field>
          <SubmitButton disabled={busy} data-testid="paylink-submit">Gerar link</SubmitButton>
        </form>
      )}
      {state.error && <Alert>{state.error}</Alert>}
      {state.link && state.waText && (
        <div className="space-y-2 rounded-lg border border-mist-200 bg-mist/40 p-3" data-testid="paylink-result">
          <p className="text-xs font-medium text-graphite-600">{state.message}</p>
          <p className="break-all rounded-md bg-white px-3 py-2 text-xs">{state.link}</p>
          <div className="flex flex-wrap gap-2">
            <a href={waLink(state.waText, state.waPhone, "PY")} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#1F8F4E] px-3.5 text-sm font-medium text-white" data-testid="paylink-wa">
              <MessageCircle className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Enviar por WhatsApp
            </a>
            <CopyText text={state.link} label="Copiar link" />
          </div>
        </div>
      )}
    </div>
  );
}
