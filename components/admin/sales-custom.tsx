"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, ImagePlus, Link2, Loader2, MessageCircle, Plus, Sparkles, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { CopyText } from "@/components/admin/copy-text";
import { waLink } from "@/lib/whatsapp";
import { keepForm } from "@/lib/use-keep-form";
import { Alert, Field, Input, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { addCustomPhoto, attachCustomSpec, createCustomShareLink, generateCustomReport, updateCustomQuote, type CustomState, type QuoteItem } from "@/app/actions/sales-custom";
import { shrinkPhoto } from "@/components/sales/custom-request-form";
import { CUSTOM_STATUS, fmtGs } from "@/lib/sales-labels";


/** Situação e valor do orçamento de um pedido. */
export function CustomQuoteForm({ id, status, amount, notes, days, items: initial, suggested }: { id: string; status: string; amount: number | null; notes: string | null; days?: number | null; items?: QuoteItem[] | null; suggested?: { title: string; description: string; hours?: number }[] | null }) {
  const router = useRouter();
  const [items, setItems] = useState<{ title: string; description: string; amount: string; hours?: number }[]>((initial ?? []).map((i) => ({ ...i, amount: i.amount ? String(i.amount) : "" })));
  // Valor da hora (fica lembrado neste aparelho): a IA estima as horas e o valor sugerido = horas × valor da hora
  const [rate, setRate] = useState("");
  useEffect(() => {
    try { setRate(window.localStorage.getItem("araujo_hour_rate") ?? ""); } catch {}
  }, []);
  const rateN = Number(rate) || 0;
  const priced = (h?: number) => (h && rateN ? String(Math.round((h * rateN) / 10000) * 10000) : "");
  const saveRate = (v: string) => {
    setRate(v);
    try { window.localStorage.setItem("araujo_hour_rate", v); } catch {}
  };
  const hasHours = (suggested ?? []).some((x) => x.hours);
  const total = items.reduce((t, i) => t + (Number(i.amount.replace(/\D/g, "")) || 0), 0);
  const set = (k: number, f: Partial<{ title: string; description: string; amount: string }>) => setItems((l) => l.map((x, j) => (j === k ? { ...x, ...f } : x)));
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
      <div className="space-y-2 sm:col-span-2" data-testid="custom-items">
        <input type="hidden" name="quote_items" value={JSON.stringify(items.filter((i) => i.title.trim()))} />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium">Itens do orçamento <span className="font-normal text-graphite-500">(o cliente vê cada um com o valor)</span></p>
          {suggested && suggested.length > 0 && (
            <button type="button" onClick={() => setItems((l) => [...l, ...suggested.map((x) => ({ title: x.title, description: x.description, hours: x.hours, amount: priced(x.hours) }))])} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-brand/30 bg-brand/5 px-2.5 text-xs font-semibold text-brand" data-testid="custom-use-suggested">
              <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" /> Usar itens sugeridos pela IA
            </button>
          )}
        </div>
        {items.map((it, k) => (
          <div key={k} className="grid gap-2 rounded-lg border border-mist-200 bg-mist/30 p-2.5 sm:grid-cols-[1fr_160px_auto]" data-testid="custom-item">
            <div className="space-y-2">
              <Input value={it.title} onChange={(e) => set(k, { title: e.target.value })} placeholder="Item (ex.: Cadastro de clientes)" maxLength={160} aria-label="Item" data-testid="custom-item-title" />
              <textarea value={it.description} onChange={(e) => set(k, { description: e.target.value })} rows={2} maxLength={1000} placeholder="Descrição para o cliente" aria-label="Descrição" className="block w-full rounded-lg border border-mist-200 bg-white px-3 py-2 text-[14px]" data-testid="custom-item-desc" />
            </div>
            <div>
              <Input value={it.amount} onChange={(e) => set(k, { amount: e.target.value.replace(/\D/g, "") })} inputMode="numeric" placeholder="Valor (Gs.)" aria-label="Valor" data-testid="custom-item-amount" />
              {it.hours ? <p className="mt-1 text-xs text-graphite-500" data-testid="custom-item-hours">IA: cerca de {it.hours} h</p> : null}
            </div>
            <button type="button" onClick={() => setItems((l) => l.filter((_, j) => j !== k))} className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-mist-200 bg-white text-graphite-500" aria-label="Remover item">
              <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        ))}
        {hasHours && (
          <div className="flex flex-wrap items-end gap-2 rounded-lg border border-brand/20 bg-brand/[0.03] p-2.5" data-testid="custom-rate">
            <Field label="Valor da sua hora (Gs.)" className="min-w-[170px] flex-1">
              <Input value={rate} onChange={(e) => saveRate(e.target.value.replace(/\D/g, ""))} inputMode="numeric" placeholder="Ex.: 100000" data-testid="custom-rate-input" />
            </Field>
            <button type="button" disabled={!rateN} onClick={() => setItems((l) => (l.some((i) => i.hours) ? l.map((i) => (i.hours ? { ...i, amount: priced(i.hours) } : i)) : [...l.filter((i) => i.title.trim()), ...(suggested ?? []).map((x) => ({ title: x.title, description: x.description, hours: x.hours, amount: priced(x.hours) }))]))} className="inline-flex h-11 items-center gap-1.5 rounded-lg bg-brand px-3 text-sm font-semibold text-white disabled:opacity-40" data-testid="custom-rate-apply">
              <Sparkles className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Sugerir valores
            </button>
            <p className="w-full text-xs text-graphite-500">A IA estima as horas de cada item; o valor sugerido é horas × valor da hora. Você pode mudar qualquer valor.</p>
          </div>
        )}
        <button type="button" onClick={() => setItems((l) => [...l, { title: "", description: "", amount: "" }])} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-dashed border-mist-200 bg-white px-3 text-sm font-medium" data-testid="custom-item-add">
          <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Adicionar item
        </button>
      </div>
      {items.some((i) => i.title.trim()) ? (
        <div className="flex min-h-[44px] items-center justify-between rounded-lg bg-graphite px-3 text-white sm:col-span-2" data-testid="custom-items-total">
          <span className="text-sm">Total</span><span className="font-semibold tabular-nums">{fmtGs(total)}</span>
        </div>
      ) : (
        <Field label="Valor total do orçamento (Gs.)" optional="opcional">
          <Input name="quote_amount" inputMode="numeric" defaultValue={amount ? String(amount) : ""} placeholder="Ex.: 3500000" data-testid="custom-amount" />
        </Field>
      )}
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

/** PDF de especificações: vai direto do navegador para o armazenamento e o servidor confere e gera o relatório. */
export function CustomSpecUpload({ id, has }: { id: string; has: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"" | "up" | "ai">("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <div>
      <button type="button" disabled={!!busy} onClick={() => input.current?.click()} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-mist-200 bg-white px-3 text-sm font-medium" data-testid="custom-spec-btn">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <FileText className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />}
        {busy === "up" ? "Enviando PDF…" : busy === "ai" ? "Lendo o PDF e montando o relatório…" : has ? "Trocar PDF" : "Anexar PDF de especificações"}
      </button>
      <input ref={input} type="file" accept="application/pdf,.pdf" className="hidden" data-testid="custom-spec-input"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          setMsg(null);
          if (file.size > 10 * 1024 * 1024) return setMsg({ ok: false, text: "O PDF passa de 10 MB." });
          setBusy("up");
          try {
            const path = `${id}/spec-${crypto.randomUUID()}.pdf`;
            const { error } = await createClient().storage.from("sales-custom").upload(path, await file.arrayBuffer(), { contentType: "application/pdf", upsert: false });
            if (error) throw error;
            setBusy("ai");
            const fd = new FormData();
            fd.append("request_id", id);
            fd.append("path", path);
            fd.append("name", file.name);
            const r = await attachCustomSpec(fd);
            setMsg(r.error ? { ok: false, text: r.error } : { ok: true, text: r.message ?? "PDF guardado." });
          } catch {
            setMsg({ ok: false, text: "Não foi possível enviar o PDF. Se for a primeira vez, confira se a migração 37 já foi rodada." });
          } finally {
            setBusy("");
            router.refresh();
          }
        }} />
      {msg && <p className={msg.ok ? "mt-2 text-sm text-emerald-700" : "mt-2 text-sm text-red-700"} data-testid="custom-spec-msg">{msg.text}</p>}
    </div>
  );
}

/** Gerar ou refazer o relatório com IA. */
export function CustomReportButton({ id, has }: { id: string; has: boolean }) {
  const router = useRouter();
  const [state, action, busy] = useActionState<CustomState, FormData>(async (p, fd) => {
    const r = await generateCustomReport(p, fd);
    if (r.ok) router.refresh();
    return r;
  }, {});
  return (
    <form onSubmit={keepForm(action)} className="space-y-2">
      <input type="hidden" name="request_id" value={id} />
      <button disabled={busy} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-brand/30 bg-brand/5 px-3 text-sm font-semibold text-brand disabled:opacity-60" data-testid="custom-report-btn">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Sparkles className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />}
        {busy ? "Montando o relatório…" : has ? "Refazer relatório com IA" : "Gerar relatório com IA"}
      </button>
      {state.error && <Alert>{state.error}</Alert>}
    </form>
  );
}
