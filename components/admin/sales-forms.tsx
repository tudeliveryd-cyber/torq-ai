"use client";

import { useActionState } from "react";
import { useRouter } from "next/navigation";
import { Link2, MessageCircle } from "lucide-react";
import { Alert, Field, Input, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { CopyText } from "@/components/admin/copy-text";
import { issueRepLink, saveVisit } from "@/app/actions/sales";
import type { AdminState } from "@/app/actions/admin";
import { waLink } from "@/lib/whatsapp";

/** Gerar o link do vendedor (mostra uma vez só: o sistema guarda apenas o resumo). */
export function RepLinkForm({ id, phone, hasLink }: { id: string; phone: string | null; hasLink: boolean }) {
  const router = useRouter();
  const [state, action] = useActionState<AdminState & { link?: string; waText?: string }, FormData>(async (p, fd) => {
    const r = await issueRepLink(p, fd);
    if (r.ok) router.refresh();
    return r;
  }, {});
  return (
    <div className="space-y-3">
      <form action={action} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="id" value={id} />
        <Field label="Validade">
          <Select name="days" defaultValue="90">
            <option value="30">30 dias</option>
            <option value="90">90 dias</option>
            <option value="180">180 dias</option>
            <option value="365">1 ano</option>
          </Select>
        </Field>
        <SubmitButton variant="secondary" data-testid="rep-issue-link">
          <Link2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          {hasLink ? "Gerar novo link" : "Gerar link"}
        </SubmitButton>
      </form>
      {hasLink && !state.link && <p className="text-xs text-graphite-500">Gerar um novo link cancela o anterior na hora.</p>}
      {state.error && <Alert>{state.error}</Alert>}
      {state.link && state.waText && (
        <div className="space-y-2 rounded-lg border border-mist-200 bg-mist/40 p-3" data-testid="rep-link-result">
          <p className="text-xs font-medium text-graphite-600">Este link aparece só agora. Mande para o vendedor:</p>
          <p className="break-all rounded-md bg-white px-3 py-2 text-xs" data-testid="rep-link">{state.link}</p>
          <div className="flex flex-wrap gap-2">
            <a href={waLink(state.waText, phone ?? undefined, "PY")} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#1F8F4E] px-3.5 text-sm font-medium text-white">
              <MessageCircle className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              Enviar por WhatsApp
            </a>
            <CopyText text={state.link} label="Copiar link" testId="rep-link-copy" />
          </div>
        </div>
      )}
    </div>
  );
}

type Opt = { id: string; name: string };
export type VisitDefaults = Partial<{
  id: string; rep_id: string; kind: string; business_name: string; contact_name: string; contact_phone: string; address: string; city: string;
  maps_url: string; date: string; time: string; product_ids: string[]; instructions: string;
}>;

/** Criar ou editar uma visita. */
export function VisitForm({ reps, products, d, today }: { reps: Opt[]; products: Opt[]; d?: VisitDefaults; today: string }) {
  const router = useRouter();
  const [state, action] = useActionState<AdminState & { visitId?: string }, FormData>(async (p, fd) => {
    const r = await saveVisit(p, fd);
    if (r.ok && r.visitId && !d?.id) router.replace(`/admin/comercial/visita/${r.visitId}`);
    else if (r.ok) router.refresh();
    return r;
  }, {});
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2" data-testid="visit-form">
      {d?.id && <input type="hidden" name="id" value={d.id} />}
      <Field label="Vendedor">
        <Select name="rep_id" defaultValue={d?.rep_id ?? ""} required>
          <option value="" disabled>Escolha</option>
          {reps.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </Select>
      </Field>
      <Field label="Tipo">
        <Select name="kind" defaultValue={d?.kind ?? "visit"}>
          <option value="visit">Visita</option>
          <option value="call">Ligação</option>
          <option value="whatsapp">WhatsApp</option>
        </Select>
      </Field>
      <Field label="Estabelecimento">
        <Input name="business_name" defaultValue={d?.business_name} required minLength={2} maxLength={160} />
      </Field>
      <Field label="Contato (nome)">
        <Input name="contact_name" defaultValue={d?.contact_name} maxLength={120} />
      </Field>
      <Field label="Telefone / WhatsApp do contato">
        <Input name="contact_phone" type="tel" defaultValue={d?.contact_phone} maxLength={30} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Data"><Input type="date" name="date" defaultValue={d?.date ?? today} required /></Field>
        <Field label="Hora"><Input type="time" name="time" defaultValue={d?.time ?? "09:00"} required /></Field>
      </div>
      <Field label="Endereço">
        <Input name="address" defaultValue={d?.address} maxLength={240} />
      </Field>
      <Field label="Cidade">
        <Input name="city" defaultValue={d?.city} maxLength={80} />
      </Field>
      <div className="sm:col-span-2">
        <Field label="Link do mapa (opcional)" hint="Cole o link do Google Maps. Sem ele, o vendedor abre o mapa pelo endereço.">
          <Input name="maps_url" type="url" defaultValue={d?.maps_url} maxLength={500} placeholder="https://maps.app.goo.gl/..." />
        </Field>
      </div>
      <fieldset className="sm:col-span-2">
        <legend className="text-sm font-medium">O que apresentar</legend>
        {products.length ? (
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {products.map((p) => (
              <label key={p.id} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-mist-200 px-3 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand-soft/60">
                <input type="checkbox" name="product_ids" value={p.id} defaultChecked={d?.product_ids?.includes(p.id)} className="h-4 w-4 accent-brand" />
                {p.name}
              </label>
            ))}
          </div>
        ) : (
          <p className="mt-1 text-sm text-graphite-500">Cadastre os sistemas na aba Sistemas.</p>
        )}
      </fieldset>
      <div className="sm:col-span-2">
        <Field label="Orientações para o vendedor">
          <textarea name="instructions" rows={3} maxLength={1000} defaultValue={d?.instructions} className="block w-full rounded-lg border border-mist-200 bg-white px-3.5 py-3 text-[15px]" />
        </Field>
      </div>
      {state.error && <div className="sm:col-span-2"><Alert>{state.error}</Alert></div>}
      {state.ok && d?.id && <div className="sm:col-span-2"><Alert tone="success">{state.message}</Alert></div>}
      <div className="sm:col-span-2"><SubmitButton data-testid="visit-save">{d?.id ? "Salvar alterações" : "Criar visita"}</SubmitButton></div>
    </form>
  );
}
