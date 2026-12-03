"use client";

import { repMsg } from "@/lib/rep-messages";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Loader2, X } from "lucide-react";
import { Alert, Field, Input } from "@/components/ui/field";
import { addCustomPhoto, repAddCustomPhoto, repSaveCustomRequest, saveCustomRequest, type CustomState } from "@/app/actions/sales-custom";

/** Reduz a foto no celular: até 1600 px, JPEG, abaixo de ~900 KB (o envio aceita até 1 MB). */
export async function shrinkPhoto(file: File): Promise<Blob> {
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

const T = {
  pt: {
    project: "Nome do projeto", client: "Cliente já cadastrado", deal: "Oportunidade (negócio)", none: "— nenhum —",
    business: "Cliente / empresa", contact: "Contato", phone: "WhatsApp / telefone", optional: "opcional",
    description: "Como é o sistema que o cliente quer", placeholder: "Ex.: quer um sistema para controlar pedidos da padaria, com cadastro de clientes, lista de produtos, impressão do pedido e relatório do dia…",
    photos: "Fotos (desenho, papel, print)", add: "Adicionar fotos", save: "Salvar pedido", sending: "Enviando fotos…", done: "Pedido salvo. A equipe vai analisar para o orçamento.",
  },
  es: {
    project: "Nombre del proyecto", client: "Cliente", deal: "Oportunidad", none: "—",
    business: "Cliente / negocio", contact: "Contacto", phone: "WhatsApp / teléfono", optional: "opcional",
    description: "Cómo es el sistema que quiere el cliente", placeholder: "Ej.: quiere un sistema para controlar los pedidos de la panadería, con clientes, lista de productos, impresión del pedido y reporte del día…",
    photos: "Fotos (dibujo, papel, captura)", add: "Agregar fotos", save: "Enviar pedido", sending: "Enviando fotos…", done: "Pedido enviado. El equipo lo va a analizar para el presupuesto.",
  },
};

/** Novo pedido de sistema personalizado: descrição + fotos. Primeiro salva o pedido, depois envia as fotos uma a uma. */
export function CustomRequestForm({ lang = "pt", token, hidden = {}, defaults = {}, clients, deals, openAfter }: {
  lang?: "pt" | "es"; token?: string; hidden?: Record<string, string>; defaults?: Partial<Record<"business_name" | "contact_name" | "contact_phone", string>>;
  clients?: { id: string; business_name: string; contact_name: string | null; contact_phone: string | null }[];
  deals?: { id: string; business_name: string; contact_name: string | null; contact_phone: string | null }[];
  openAfter?: boolean;
}) {
  const t = T[lang];
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<{ file: File; url: string }[]>([]);
  const [busy, setBusy] = useState<false | "save" | "photos">(false);
  const [state, setState] = useState<CustomState>({});
  useEffect(() => () => files.forEach((f) => URL.revokeObjectURL(f.url)), [files]);

  const fill = (c?: { business_name: string; contact_name: string | null; contact_phone: string | null }) => {
    const f = form.current;
    if (!c || !f) return;
    (f.elements.namedItem("business_name") as HTMLInputElement).value = c.business_name;
    (f.elements.namedItem("contact_name") as HTMLInputElement).value = c.contact_name ?? "";
    (f.elements.namedItem("contact_phone") as HTMLInputElement).value = c.contact_phone ?? "";
  };

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy("save");
    setState({});
    try {
      const r = token ? await repSaveCustomRequest({}, fd) : await saveCustomRequest({}, fd);
      if (!r.ok || !r.id) return setState(r);
      setBusy("photos");
      for (const f of files) {
        const blob = await shrinkPhoto(f.file).catch(() => null);
        if (!blob) continue;
        const p = new FormData();
        p.append("request_id", r.id);
        if (token) p.append("t", token);
        p.append("photo", new File([blob], "foto.jpg", { type: "image/jpeg" }));
        const up = token ? await repAddCustomPhoto(p) : await addCustomPhoto(p);
        if (up.error) {
          setState({ error: up.error });
          break;
        }
      }
      setFiles([]);
      form.current?.reset();
      setState((s) => (s.error ? s : { ok: true, message: t.done }));
      if (openAfter && !token) router.push(`/comercial/personalizados/${r.id}`);
      else router.refresh();
    } catch {
      setState({ error: lang === "es" ? "No se pudo enviar. Revise la conexión." : "Não foi possível enviar. Confira a internet." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form ref={form} onSubmit={submit} className="grid gap-3 sm:grid-cols-2" data-testid="custom-form">
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {token && <input type="hidden" name="t" value={token} />}
      {(clients?.length || deals?.length) ? (
        <>
          {clients && clients.length > 0 && (
            <Field label={t.client} optional={t.optional}>
              <select name="client_id" defaultValue="" onChange={(e) => fill(clients.find((c) => c.id === e.target.value))} className="block h-11 w-full rounded-lg border border-mist-200 bg-white px-3 text-[15px]" data-testid="custom-client">
                <option value="">{t.none}</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.business_name}</option>)}
              </select>
            </Field>
          )}
          {deals && deals.length > 0 && (
            <Field label={t.deal} optional={t.optional}>
              <select name="deal_id" defaultValue="" onChange={(e) => fill(deals.find((c) => c.id === e.target.value))} className="block h-11 w-full rounded-lg border border-mist-200 bg-white px-3 text-[15px]" data-testid="custom-deal">
                <option value="">{t.none}</option>
                {deals.map((c) => <option key={c.id} value={c.id}>{c.business_name}</option>)}
              </select>
            </Field>
          )}
        </>
      ) : null}
      <Field label={t.business} className="sm:col-span-2">
        <Input name="business_name" required minLength={2} maxLength={160} defaultValue={defaults.business_name} data-testid="custom-business" />
      </Field>
      <Field label={t.project} optional={t.optional} className="sm:col-span-2">
        <Input name="project_name" maxLength={160} data-testid="custom-project" />
      </Field>
      <Field label={t.contact} optional={t.optional}>
        <Input name="contact_name" maxLength={120} defaultValue={defaults.contact_name} />
      </Field>
      <Field label={t.phone} optional={t.optional}>
        <Input name="contact_phone" inputMode="tel" maxLength={30} defaultValue={defaults.contact_phone} />
      </Field>
      <Field label={t.description} className="sm:col-span-2">
        <textarea name="description" required minLength={5} maxLength={5000} rows={6} placeholder={t.placeholder} className="block w-full rounded-lg border border-mist-200 bg-white px-3.5 py-3 text-[15px]" data-testid="custom-description" />
      </Field>
      <div className="sm:col-span-2">
        <p className="mb-1.5 text-sm font-medium text-graphite">{t.photos} <span className="text-xs font-normal text-graphite-500">{t.optional}</span></p>
        <div className="flex flex-wrap gap-2">
          {files.map((f, i) => (
            <div key={f.url} className="relative h-20 w-20 overflow-hidden rounded-lg border border-mist-200">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={f.url} alt="" className="h-full w-full object-cover" />
              <button type="button" onClick={() => setFiles((l) => l.filter((_, j) => j !== i))} className="absolute right-0.5 top-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white" aria-label="Remover">
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
          <button type="button" onClick={() => input.current?.click()} className="flex h-20 w-20 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-graphite-500/50 text-[11px] font-medium text-graphite-600" data-testid="custom-add-photo">
            <ImagePlus className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            {t.add}
          </button>
        </div>
        <input ref={input} type="file" accept="image/*" multiple className="hidden" data-testid="custom-photo-input"
          onChange={(e) => {
            const picked = Array.from(e.target.files ?? []).slice(0, 12 - files.length).map((file) => ({ file, url: URL.createObjectURL(file) }));
            e.target.value = "";
            setFiles((l) => [...l, ...picked]);
          }} />
      </div>
      {state.error && <div className="sm:col-span-2"><Alert>{token ? repMsg(lang, state.error) : state.error}</Alert></div>}
      {state.ok && state.message && <div className="sm:col-span-2"><Alert tone="success">{token ? repMsg(lang, state.message) : state.message}</Alert></div>}
      <div className="sm:col-span-2">
        <button disabled={!!busy} className="inline-flex h-11 items-center gap-2 rounded-lg bg-brand px-5 text-[15px] font-medium text-white disabled:opacity-50" data-testid="custom-save">
          {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {busy === "photos" ? t.sending : t.save}
        </button>
      </div>
    </form>
  );
}
