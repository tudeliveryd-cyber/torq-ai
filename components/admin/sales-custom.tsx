"use client";

import { useActionState, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Loader2 } from "lucide-react";
import { keepForm } from "@/lib/use-keep-form";
import { Alert, Field, Input, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { addCustomPhoto, updateCustomQuote, type CustomState } from "@/app/actions/sales-custom";
import { shrinkPhoto } from "@/components/sales/custom-request-form";
import { CUSTOM_STATUS } from "@/lib/sales-labels";


/** Situação e valor do orçamento de um pedido. */
export function CustomQuoteForm({ id, status, amount, notes }: { id: string; status: string; amount: number | null; notes: string | null }) {
  const router = useRouter();
  const [state, action] = useActionState<CustomState, FormData>(async (p, fd) => {
    const r = await updateCustomQuote(p, fd);
    if (r.ok) router.refresh();
    return r;
  }, {});
  return (
    <form onSubmit={keepForm(action)} className="grid gap-3 sm:grid-cols-2" data-testid="custom-quote">
      <input type="hidden" name="id" value={id} />
      <Field label="Situação">
        <Select name="status" defaultValue={status} data-testid="custom-status">
          {Object.entries(CUSTOM_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </Select>
      </Field>
      <Field label="Valor do orçamento (Gs.)" optional="opcional">
        <Input name="quote_amount" inputMode="numeric" defaultValue={amount ? String(amount) : ""} placeholder="Ex.: 3500000" data-testid="custom-amount" />
      </Field>
      <Field label="Anotações do orçamento" optional="opcional" className="sm:col-span-2">
        <textarea name="quote_notes" rows={2} maxLength={2000} defaultValue={notes ?? ""} className="block w-full rounded-lg border border-mist-200 bg-white px-3.5 py-3 text-[15px]" placeholder="Ex.: prazo de 30 dias, inclui treinamento…" />
      </Field>
      {state.error && <div className="sm:col-span-2"><Alert>{state.error}</Alert></div>}
      <div className="sm:col-span-2"><SubmitButton variant="secondary" data-testid="custom-quote-save" pendingLabel="Salvando…">Salvar</SubmitButton></div>
    </form>
  );
}

/** Adicionar mais fotos a um pedido que já existe. */
export function CustomAddPhotos({ id }: { id: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <button type="button" disabled={busy} onClick={() => input.current?.click()} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-mist-200 bg-white px-3 text-sm font-medium" data-testid="custom-more-photos">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ImagePlus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />}
        {busy ? "Enviando…" : "Adicionar fotos"}
      </button>
      <input ref={input} type="file" accept="image/*" multiple className="hidden"
        onChange={async (e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (!files.length) return;
          setBusy(true);
          setError(null);
          try {
            for (const file of files) {
              const blob = await shrinkPhoto(file);
              const fd = new FormData();
              fd.append("request_id", id);
              fd.append("photo", new File([blob], "foto.jpg", { type: "image/jpeg" }));
              const r = await addCustomPhoto(fd);
              if (r.error) { setError(r.error); break; }
            }
          } catch {
            setError("Não foi possível enviar a foto.");
          } finally {
            setBusy(false);
            router.refresh();
          }
        }} />
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}
