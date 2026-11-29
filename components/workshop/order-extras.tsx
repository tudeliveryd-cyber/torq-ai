"use client";

import { useRef, useState, useTransition } from "react";
import { Camera, Eye, EyeOff, Loader2, Plus, Trash2, X } from "lucide-react";
import { addOrderPayment, removeOrderPayment, removeOrderPhoto, toggleOrderPhoto, uploadOrderPhoto } from "@/app/actions/workshop";
import { Field, Input, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { WsForm } from "@/components/workshop/ui";
import type { Dictionary } from "@/lib/i18n/dictionaries/pt";

type W = Dictionary["app"]["workshop"];

/** Formulário para registrar um pagamento (valor sugerido = saldo pendente). */
export function PaymentForm({ t, orderId, suggested, today }: { t: W; orderId: string; suggested: string; today: string }) {
  const p = t.payments;
  return (
    <WsForm action={addOrderPayment} errors={t.errors} resetOnSuccess className="border-t border-mist-200 p-5">
      <input type="hidden" name="order_id" value={orderId} />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[150px_150px_150px_1fr_auto] sm:items-end">
        <Field label={p.amount}>
          <Input name="amount" inputMode="decimal" required defaultValue={suggested} data-testid="payment-amount" />
        </Field>
        <Field label={p.method}>
          <Select name="method" defaultValue="cash" data-testid="payment-method">
            {Object.entries(p.methods).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </Select>
        </Field>
        <Field label={p.date}>
          <Input name="paid_on" type="date" required defaultValue={today} />
        </Field>
        <Field label={p.note}>
          <Input name="note" maxLength={200} />
        </Field>
        <SubmitButton size="sm" className="h-11" data-testid="payment-add">
          <Plus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          {p.add}
        </SubmitButton>
      </div>
    </WsForm>
  );
}

export function RemovePayment({ id, label }: { id: string; label: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={pending}
      onClick={() => start(async () => void (await removeOrderPayment(id)))}
      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-graphite-500 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
      data-testid="payment-remove"
    >
      {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />}
    </button>
  );
}

/** Reduz a foto no celular: até 1600 px, JPEG, abaixo de ~900 KB (o envio aceita até 1 MB). */
async function shrinkPhoto(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, fail) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = fail;
      i.src = url;
    });
    for (const max of [1600, 1280, 1024]) {
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.naturalWidth * k));
      c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const g = c.getContext("2d")!;
      g.fillStyle = "#FFFFFF";
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      for (const q of [0.82, 0.7]) {
        const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", q));
        if (blob && blob.size <= 900 * 1024) return blob;
      }
    }
    throw new Error("too_big");
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Fotos da OS: enviar (várias de uma vez), mostrar/ocultar para o cliente e excluir. */
export function OrderPhotos({ t, orderId, photos, canWrite }: { t: W; orderId: string; photos: { id: string; url: string | null; show_client: boolean }[]; canWrite: boolean }) {
  const f = t.photos;
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const full = photos.length >= 8;
  return (
    <section className="rounded-xl border border-mist-200 bg-white p-5 sm:p-6" data-testid="order-photos">
      <h2 className="flex items-center gap-2 font-semibold"><Camera className="h-5 w-5 text-brand" strokeWidth={1.75} aria-hidden="true" />{f.title}</h2>
      <p className="mt-1 text-sm text-graphite-600">{f.hint}</p>
      {photos.length === 0 ? (
        <p className="mt-4 text-sm text-graphite-500">{f.empty}</p>
      ) : (
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {photos.map((p) => (
            <li key={p.id} className="overflow-hidden rounded-lg border border-mist-200" data-testid="photo-item" data-visible={p.show_client ? "1" : "0"}>
              {p.url ? (
                <a href={p.url} target="_blank" rel="noopener">
                  {/* eslint-disable-next-line @next/next/no-img-element -- link temporário do armazenamento */}
                  <img src={p.url} alt="" className="aspect-square w-full object-cover" />
                </a>
              ) : (
                <div className="aspect-square w-full bg-mist" />
              )}
              {canWrite && (
                <div className="flex items-center justify-between gap-1 px-2 py-1.5">
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => start(async () => void (await toggleOrderPhoto(p.id, !p.show_client)))}
                    className={`inline-flex items-center gap-1 text-xs ${p.show_client ? "text-emerald-700" : "text-graphite-500"}`}
                    data-testid="photo-toggle"
                  >
                    {p.show_client ? <Eye className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" /> : <EyeOff className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />}
                    {p.show_client ? f.visible : f.hidden}
                  </button>
                  <button type="button" disabled={pending} title={f.remove} aria-label={f.remove} onClick={() => start(async () => void (await removeOrderPhoto(p.id)))} className="text-graphite-500 hover:text-red-600" data-testid="photo-remove">
                    <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
      {canWrite && (
        <div className="mt-4">
          <input
            ref={input}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            data-testid="photo-input"
            onChange={async (e) => {
              const files = Array.from(e.target.files ?? []).slice(0, 8 - photos.length);
              e.target.value = "";
              if (!files.length) return;
              setBusy(true);
              setError(null);
              try {
                for (const file of files) {
                  const blob = await shrinkPhoto(file);
                  const fd = new FormData();
                  fd.append("order_id", orderId);
                  fd.append("photo", new File([blob], "foto.jpg", { type: "image/jpeg" }));
                  const r = await uploadOrderPhoto(fd);
                  if (r?.error) {
                    setError(t.errors[r.error] ?? f.error);
                    break;
                  }
                }
              } catch {
                setError(f.error);
              } finally {
                setBusy(false);
              }
            }}
          />
          {full ? (
            <p className="text-sm text-graphite-500">{f.limit}</p>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => input.current?.click()}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-mist-200 bg-white px-3.5 text-sm font-medium hover:border-graphite-500 disabled:opacity-60"
              data-testid="photo-add"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Camera className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />}
              {busy ? f.adding : f.add}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
