"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Field, Input } from "@/components/ui/field";
import { keepForm } from "@/lib/use-keep-form";
import { clientDecideQuote, type CustomState } from "@/app/actions/sales-custom";

/** O cliente aprova (com o nome) ou recusa o orçamento. */
export function ClientDecisionForm({ token }: { token: string }) {
  const router = useRouter();
  const [reject, setReject] = useState(false);
  const [state, action, busy] = useActionState<CustomState, FormData>(async (p, fd) => {
    const r = await clientDecideQuote(p, fd);
    if (r.ok) router.refresh();
    return r;
  }, {});
  return (
    <form onSubmit={keepForm(action)} className="space-y-3" data-testid="proposal-form">
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="decision" value={reject ? "rejected" : "approved"} />
      <Field label="Su nombre" optional={reject ? "opcional" : undefined}>
        <Input name="client_name" maxLength={120} autoComplete="name" required={!reject} data-testid="proposal-name" />
      </Field>
      <Field label={reject ? "¿Qué le gustaría cambiar?" : "Comentario"} optional="opcional">
        <textarea name="client_comment" rows={3} maxLength={1000} className="block w-full rounded-lg border border-mist-200 bg-white px-3.5 py-3 text-[15px]" data-testid="proposal-comment" />
      </Field>
      {state.error && <Alert>{state.error}</Alert>}
      {reject ? (
        <div className="flex flex-wrap gap-2">
          <button disabled={busy} className="inline-flex h-12 items-center rounded-xl bg-red-700 px-5 font-semibold text-white disabled:opacity-50" data-testid="proposal-reject-confirm">Rechazar presupuesto</button>
          <button type="button" onClick={() => setReject(false)} className="inline-flex h-12 items-center rounded-xl border border-mist-200 px-5 font-semibold">Volver</button>
        </div>
      ) : (
        <div className="space-y-2">
          <button disabled={busy} className="flex h-12 w-full items-center justify-center rounded-xl bg-[#1F8F4E] font-semibold text-white disabled:opacity-50" data-testid="proposal-approve">Aprobar presupuesto</button>
          <button type="button" onClick={() => setReject(true)} className="w-full py-2 text-sm font-medium text-graphite-600 underline" data-testid="proposal-reject">No aprobar</button>
        </div>
      )}
    </form>
  );
}
