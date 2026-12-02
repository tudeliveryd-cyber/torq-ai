"use client";

import { useActionState, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Link2, Loader2, MessageCircle } from "lucide-react";
import { CopyText } from "@/components/admin/copy-text";
import { waLink } from "@/lib/whatsapp";
import { keepForm } from "@/lib/use-keep-form";
import { Alert, Field, Input, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { addCustomPhoto, createCustomShareLink, updateCustomQuote, type CustomState } from "@/app/actions/sales-custom";
import { shrinkPhoto } from "@/components/sales/custom-request-form";
import { CUSTOM_STATUS } from "@/lib/sales-labels";


/** Situação e valor do orçamento de um pedido. */
export function CustomQuoteForm({ id, status, amount, notes, days }: { id: string; status: string; amount: number | null; notes: string | null; days?: number | null }) {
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
      <Field label="Prazo de entrega (dias)" optional="opcional">
        <Input name="quote_days" inputMode="numeric" defaultValue={days ? String(days) : ""} placeholder="Ex.: 30" data-testid="custom-days" />
      </Field>
      <Field label="O que inclui / condições" optional="opcional" className="sm:col-span-2">
        <textarea name="quote_notes" rows={2} maxLength={2000} defaultValue={notes ?? ""} className="block w-full rounded-lg border border-mist-200 bg-white px-3.5 py-3 text-[15px]" placeholder="O cliente vê este texto no link. Ex.: inclui instalação, treinamento e 3 meses de suporte. 50% na aprovação e 50% na entrega." />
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

/** Link do orçamento para o cliente aprovar (aparece uma vez só; gerar de novo cancela o anterior). */
export function CustomShareLink({ id, hasLink, canShare }: { id: string; hasLink: boolean; canShare: boolean }) {
  const router = useRouter();
  const [state, action, busy] = useActionState<CustomState & { link?: string; waText?: string; phone?: string | null }, FormData>(async (p, fd) => {
    const r = await createCustomShareLink(p, fd);
    if (r.ok) router.refresh();
    return r;
  }, {});
  return (
    <div className="space-y-2">
      <form onSubmit={keepForm(action)}>
        <input type="hidden" name="id" value={id} />
        <button disabled={busy || !canShare} className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand px-4 text-sm font-semibold text-white disabled:opacity-50" data-testid="custom-share">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Link2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />}
          {hasLink ? "Gerar novo link para o cliente" : "Gerar link para o cliente aprovar"}
        </button>
      </form>
      {!canShare && <p className="text-xs text-graphite-500">Coloque o valor do orçamento e salve para liberar o link.</p>}
      {hasLink && !state.link && <p className="text-xs text-graphite-500">Gerar um novo link cancela o anterior.</p>}
      {state.error && <Alert>{state.error}</Alert>}
      {state.link && state.waText && (
        <div className="space-y-2 rounded-lg border border-mist-200 bg-mist/40 p-3" data-testid="custom-share-result">
          <p className="text-xs font-medium text-graphite-600">Este link aparece só agora. Mande para o cliente:</p>
          <p className="break-all rounded-md bg-white px-3 py-2 text-xs" data-testid="custom-share-link">{state.link}</p>
          <div className="flex flex-wrap gap-2">
            <a href={waLink(state.waText, state.phone ?? undefined, "PY")} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#1F8F4E] px-3.5 text-sm font-medium text-white">
              <MessageCircle className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              Enviar por WhatsApp
            </a>
            <CopyText text={state.link} label="Copiar link" testId="custom-share-copy" />
          </div>
        </div>
      )}
    </div>
  );
}
