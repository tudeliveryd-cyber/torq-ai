"use client";

import { keepForm } from "@/lib/use-keep-form";
import { useActionState, useRef } from "react";
import { useRouter } from "next/navigation";
import { Alert, Field, Input, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { saveOwnerTask } from "@/app/actions/sales-owner";
import type { AdminState } from "@/app/actions/admin";

export type OwnerTaskDefaults = Partial<{ id: string; kind: string; title: string; date: string; time: string; contact_name: string; contact_phone: string; address: string; notes: string }>;

/** Criar ou editar um compromisso da Minha agenda. */
export function OwnerTaskForm({ d, onDone }: { d?: OwnerTaskDefaults; onDone?: string }) {
  const router = useRouter();
  const ref = useRef<HTMLFormElement>(null);
  const [state, action] = useActionState<AdminState, FormData>(async (p, fd) => {
    const r = await saveOwnerTask(p, fd);
    if (r.ok) {
      if (!d?.id) ref.current?.reset();
      // Fecha o painel de edição/criação (o <details> em volta)
      ref.current?.closest("details")?.removeAttribute("open");
      if (onDone) router.replace(onDone);
      router.refresh();
    }
    return r;
  }, {});
  return (
    <form ref={ref} onSubmit={keepForm(action)} className="grid gap-3 sm:grid-cols-2" data-testid="owner-form">
      {d?.id && <input type="hidden" name="id" value={d.id} />}
      <Field label="O que é" className="sm:col-span-2">
        <Input name="title" required minLength={2} maxLength={160} defaultValue={d?.title} placeholder="Ex.: Reunião com a Oficina Uno" data-testid="owner-title" />
      </Field>
      <Field label="Tipo">
        <Select name="kind" defaultValue={d?.kind ?? "meeting"} data-testid="owner-kind">
          <option value="meeting">Reunião</option>
          <option value="call">Ligação</option>
          <option value="visit">Visita</option>
          <option value="task">Tarefa</option>
          <option value="reminder">Lembrete</option>
        </Select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Dia">
          <Input type="date" name="date" required defaultValue={d?.date} data-testid="owner-date" />
        </Field>
        <Field label="Hora" optional="opcional">
          <Input type="time" name="time" defaultValue={d?.time} data-testid="owner-time" />
        </Field>
      </div>
      <Field label="Contato" optional="opcional">
        <Input name="contact_name" maxLength={120} defaultValue={d?.contact_name} />
      </Field>
      <Field label="WhatsApp / telefone" optional="opcional">
        <Input name="contact_phone" inputMode="tel" maxLength={30} defaultValue={d?.contact_phone} data-testid="owner-phone" />
      </Field>
      <Field label="Endereço" optional="opcional" className="sm:col-span-2">
        <Input name="address" maxLength={300} defaultValue={d?.address} />
      </Field>
      <Field label="Anotações" optional="opcional" className="sm:col-span-2">
        <textarea name="notes" rows={2} maxLength={1000} defaultValue={d?.notes} className="block w-full rounded-lg border border-mist-200 bg-white px-3.5 py-3 text-[15px]" />
      </Field>
      {state.error && <div className="sm:col-span-2"><Alert>{state.error}</Alert></div>}
      <div className="sm:col-span-2">
        <SubmitButton data-testid="owner-save" pendingLabel="Salvando…">{d?.id ? "Salvar alterações" : "Adicionar à minha agenda"}</SubmitButton>
      </div>
    </form>
  );
}
