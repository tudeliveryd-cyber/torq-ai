"use client";

import { useActionState, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import clsx from "clsx";
import type { WsState } from "@/app/actions/workshop";
import { Alert } from "@/components/ui/field";
import { Button } from "@/components/ui/button";

/** Formulário da oficina com mensagens de erro/sucesso vindas da ação do servidor. */
export function WsForm({
  action,
  errors,
  saved,
  resetOnSuccess = false,
  className,
  children,
}: {
  action: (prev: WsState, fd: FormData) => Promise<WsState>;
  errors: Record<string, string>;
  saved?: string;
  resetOnSuccess?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLFormElement>(null);
  const [state, formAction] = useActionState<WsState, FormData>(action, {});
  const [shown, setShown] = useState<WsState>({});
  const [version, setVersion] = useState(0);
  useEffect(() => {
    setShown(state);
    if (state.ok && resetOnSuccess) ref.current?.reset();
    // Depois de salvar, o React limpa o formulário para os valores iniciais da montagem.
    // Remontar os campos faz com que mostrem os valores atualizados vindos do servidor.
    if (state.ok && !resetOnSuccess) setVersion((v) => v + 1);
    if (state.ok) {
      const id = setTimeout(() => setShown({}), 3500);
      return () => clearTimeout(id);
    }
  }, [state, resetOnSuccess]);
  return (
    <form ref={ref} action={formAction}>
      <div key={version} className={clsx("space-y-4", className)}>
        {shown.error && <Alert>{errors[shown.error] ?? errors.generic}</Alert>}
        {shown.ok && saved && <Alert tone="success">{saved}</Alert>}
        {children}
      </div>
    </form>
  );
}

/** Botão que executa uma ação do servidor sem formulário (remover item, mudar status). */
export function ActionButton({
  run,
  children,
  className,
  variant = "ghost",
  title,
}: {
  run: () => Promise<unknown>;
  children: ReactNode;
  className?: string;
  variant?: "ghost" | "secondary" | "primary";
  title?: string;
}) {
  const [pending, start] = useTransition();
  return (
    <Button type="button" variant={variant} size="sm" className={className} disabled={pending} title={title} aria-label={title} onClick={() => start(async () => void (await run()))}>
      {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </Button>
  );
}

/** Seleção de veículo que depende do cliente escolhido. */
export function ClientVehiclePicker({
  clients,
  vehicles,
  labels,
  defaultClient,
  defaultVehicle,
  required = true,
}: {
  clients: { id: string; name: string }[];
  vehicles: { id: string; client_id: string; label: string }[];
  labels: { client: string; vehicle: string; none: string };
  defaultClient?: string;
  defaultVehicle?: string;
  required?: boolean;
}) {
  const [client, setClient] = useState(defaultClient ?? (required ? clients[0]?.id ?? "" : ""));
  const list = vehicles.filter((v) => v.client_id === client);
  const select =
    "h-11 w-full rounded-lg border border-mist-200 bg-white px-3 text-[15px] text-graphite outline-none focus:border-brand";
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium">{labels.client}</span>
        <select name="client_id" className={select} value={client} onChange={(e) => setClient(e.target.value)} required={required}>
          {!required && <option value="">{labels.none}</option>}
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium">{labels.vehicle}</span>
        <select key={client} name="vehicle_id" className={select} defaultValue={list.some((v) => v.id === defaultVehicle) ? defaultVehicle : undefined} required={required}>
          {!required && <option value="">{labels.none}</option>}
          {list.map((v) => (
            <option key={v.id} value={v.id}>
              {v.label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
