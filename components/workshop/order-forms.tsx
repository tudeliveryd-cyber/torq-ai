"use client";

import { useTransition } from "react";
import { Loader2, Plus, X } from "lucide-react";
import { addOrderItem, createOrder, removeOrderItem, searchPickerClients, updateOrder, updateOrderItem } from "@/app/actions/workshop";
import { Field, Input, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { ClientVehiclePicker, pickerLabels, WsForm } from "@/components/workshop/ui";
import type { Dictionary } from "@/lib/i18n/dictionaries/pt";

type W = Dictionary["app"]["workshop"];
type Conv = { id: string; title: string };
const textarea = "w-full rounded-lg border border-mist-200 bg-white px-3 py-2 text-[15px] outline-none focus:border-brand disabled:bg-mist";

function ConversationSelect({ t, conversations, value }: { t: W; conversations: Conv[]; value?: string | null }) {
  return (
    <Field label={t.fields.conversation}>
      <Select name="conversation_id" defaultValue={value ?? ""}>
        <option value="">{t.fields.none}</option>
        {conversations.map((c) => (
          <option key={c.id} value={c.id}>{c.title || c.id.slice(0, 8)}</option>
        ))}
      </Select>
    </Field>
  );
}

export function NewOrderForm({
  t,
  clients,
  vehicles,
  conversations,
  defaultClient,
  totalClients,
  submit,
}: {
  t: W;
  clients: { id: string; name: string }[];
  vehicles: { id: string; client_id: string; label: string }[];
  conversations: Conv[];
  defaultClient?: string;
  totalClients?: number;
  submit: string;
}) {
  return (
    <WsForm action={createOrder} errors={t.errors}>
      <ClientVehiclePicker
        clients={clients}
        vehicles={vehicles}
        labels={pickerLabels(t, clients.length, totalClients)}
        defaultClient={defaultClient}
        total={totalClients}
        search={searchPickerClients}
      />
      <Field label={t.fields.complaint}>
        <textarea name="complaint" rows={3} maxLength={2000} className={textarea} />
      </Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label={t.fields.mileage}>
          <Input name="mileage" type="number" inputMode="numeric" min={0} />
        </Field>
        <ConversationSelect t={t} conversations={conversations} />
      </div>
      <SubmitButton>{submit}</SubmitButton>
    </WsForm>
  );
}

export function OrderEditForm({
  t,
  order,
  conversations,
  canWrite,
  submit,
  nextService,
}: {
  t: W;
  order: { id: string; status: string; complaint: string | null; diagnosis: string | null; notes: string | null; mileage: number | null; conversation_id: string | null };
  conversations: Conv[];
  canWrite: boolean;
  submit: string;
  nextService?: { date: string | null; km: number | null; unit: string };
}) {
  return (
    <WsForm action={updateOrder} errors={t.errors} saved={t.saved}>
      <input type="hidden" name="id" value={order.id} />
      <fieldset disabled={!canWrite} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={t.fields.status}>
            <Select name="status" defaultValue={order.status}>
              {Object.entries(t.orders.status).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </Select>
          </Field>
          <Field label={t.fields.mileage}>
            <Input name="mileage" type="number" inputMode="numeric" min={0} defaultValue={order.mileage ?? ""} />
          </Field>
        </div>
        <Field label={t.fields.complaint}>
          <textarea name="complaint" rows={2} maxLength={2000} defaultValue={order.complaint ?? ""} className={textarea} />
        </Field>
        <Field label={t.fields.diagnosis}>
          <textarea name="diagnosis" rows={4} maxLength={4000} defaultValue={order.diagnosis ?? ""} className={textarea} />
        </Field>
        <Field label={t.fields.notes}>
          <textarea name="notes" rows={2} maxLength={2000} defaultValue={order.notes ?? ""} className={textarea} />
        </Field>
        <ConversationSelect t={t} conversations={conversations} value={order.conversation_id} />
        {nextService && (
          <div className="rounded-lg border border-mist-200 bg-mist/60 p-4" data-testid="next-service">
            <p className="text-sm font-medium">{t.returns.section}</p>
            <p className="mt-0.5 text-xs text-graphite-500">{t.returns.sectionHint}</p>
            <input type="hidden" name="next_service_prev" value={`${nextService.date ?? ""}|${nextService.km ?? ""}`} />
            <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label={t.fields.nextServiceDate}>
                <Input name="next_service_date" type="date" defaultValue={nextService.date ?? ""} />
              </Field>
              <Field label={t.fields.nextServiceKm.replace("{unit}", nextService.unit)}>
                <Input name="next_service_km" type="number" inputMode="numeric" min={0} defaultValue={nextService.km ?? ""} />
              </Field>
            </div>
          </div>
        )}
      </fieldset>
      {canWrite && <SubmitButton>{submit}</SubmitButton>}
    </WsForm>
  );
}

export function AddItemForm({ t, orderId }: { t: W; orderId: string }) {
  return (
    <WsForm action={addOrderItem} errors={t.errors} resetOnSuccess className="border-t border-mist-200 p-5">
      <input type="hidden" name="order_id" value={orderId} />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[160px_1fr_90px_150px_auto] sm:items-end">
        <Field label={t.fields.kind}>
          <Select name="kind" defaultValue="labor">
            <option value="labor">{t.orders.kinds.labor}</option>
            <option value="part">{t.orders.kinds.part}</option>
          </Select>
        </Field>
        <Field label={t.fields.description}>
          <Input name="description" required maxLength={200} />
        </Field>
        <Field label={t.fields.quantity}>
          <Input name="quantity" type="number" inputMode="decimal" step="0.01" min="0.01" defaultValue="1" required />
        </Field>
        <Field label={t.fields.unitPrice}>
          <Input name="unit_price" inputMode="decimal" required placeholder="0" />
        </Field>
        <SubmitButton size="sm" className="h-11">
          <Plus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          <span className="sm:sr-only">{t.orders.addItem}</span>
        </SubmitButton>
      </div>
    </WsForm>
  );
}

/** Correção de um item já lançado (descrição, tipo, quantidade e valor). */
export function EditItemForm({ t, item, cancelHref, submit, cancel }: { t: W; item: { id: string; kind: "labor" | "part"; description: string; quantity: number; unit_price: number }; cancelHref: string; submit: string; cancel: string }) {
  return (
    <WsForm action={updateOrderItem} errors={t.errors} className="border-t border-brand/40 bg-brand-soft/40 p-5">
      <input type="hidden" name="id" value={item.id} />
      <p className="text-sm font-medium">{t.orders.editItem}</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[160px_1fr_90px_150px] sm:items-end">
        <Field label={t.fields.kind}>
          <Select name="kind" defaultValue={item.kind}>
            <option value="labor">{t.orders.kinds.labor}</option>
            <option value="part">{t.orders.kinds.part}</option>
          </Select>
        </Field>
        <Field label={t.fields.description}>
          <Input name="description" required maxLength={200} defaultValue={item.description} />
        </Field>
        <Field label={t.fields.quantity}>
          <Input name="quantity" type="number" inputMode="decimal" step="0.01" min="0.01" defaultValue={String(Number(item.quantity))} required />
        </Field>
        <Field label={t.fields.unitPrice}>
          <Input name="unit_price" inputMode="decimal" required defaultValue={String(Number(item.unit_price))} />
        </Field>
      </div>
      <div className="flex items-center gap-3">
        <SubmitButton size="sm">{submit}</SubmitButton>
        <a href={cancelHref} className="text-sm text-graphite-600 hover:text-graphite">{cancel}</a>
      </div>
    </WsForm>
  );
}

export function RemoveItem({ id, label }: { id: string; label: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={pending}
      onClick={() => start(async () => void (await removeOrderItem(id)))}
      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-graphite-500 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
    >
      {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />}
    </button>
  );
}
