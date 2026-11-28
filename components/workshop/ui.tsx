"use client";

import { useActionState, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import clsx from "clsx";
import type { WsState } from "@/app/actions/workshop";
import type { Dictionary } from "@/lib/i18n/dictionaries/pt";
import { fmt } from "@/lib/i18n/format";
import { useKeepFormValues } from "@/lib/use-keep-form-values";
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
  const [state, formAction] = useActionState<WsState, FormData>(action, {});
  const { ref, onSubmit } = useKeepFormValues(Boolean(state.error), state);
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
  }, [state, resetOnSuccess, ref]);
  return (
    <form ref={ref} action={formAction} onSubmit={onSubmit}>
      <div key={version} className={clsx("space-y-4", className)}>
        {shown.error && <Alert>{errors[shown.error] ?? errors.generic}</Alert>}
        {state.confirm && <input type="hidden" name="confirm_duplicate" value="1" />}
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

/** Seleção de cliente e veículo. Com muitos clientes, a busca consulta o servidor (nome, telefone ou placa). */
export function ClientVehiclePicker({
  clients,
  vehicles,
  labels,
  defaultClient,
  defaultVehicle,
  required = true,
  total,
  search,
}: {
  clients: { id: string; name: string }[];
  vehicles: { id: string; client_id: string; label: string }[];
  labels: { client: string; vehicle: string; none: string; search?: string; more?: string; empty?: string };
  defaultClient?: string;
  defaultVehicle?: string;
  required?: boolean;
  /** Total de clientes da oficina (a lista inicial traz só os primeiros). */
  total?: number;
  /** Busca no servidor: devolve clientes com seus veículos. */
  search?: (q: string) => Promise<{ id: string; name: string; vehicles: { id: string; label: string }[] }[]>;
}) {
  const [list, setList] = useState(clients);
  const [allVehicles, setAllVehicles] = useState(vehicles);
  const [client, setClient] = useState(defaultClient ?? (required ? clients[0]?.id ?? "" : ""));
  const [query, setQuery] = useState("");
  const [searching, startSearch] = useTransition();
  const [searched, setSearched] = useState(false);
  const seq = useRef(0);
  const vehicleList = allVehicles.filter((v) => v.client_id === client);
  const select =
    "h-11 w-full rounded-lg border border-mist-200 bg-white px-3 text-[15px] text-graphite outline-none focus:border-brand";
  const searchable = Boolean(search) && (total ?? clients.length) > clients.length;

  const runSearch = (value: string) => {
    setQuery(value);
    if (!search) return;
    const id = ++seq.current;
    const term = value.trim();
    startSearch(async () => {
      const found = term.length >= 2 ? await search(term) : null;
      if (id !== seq.current) return; // chegou uma busca mais nova
      if (!found) {
        setList(clients);
        setAllVehicles(vehicles);
        setSearched(false);
        return;
      }
      const next = required ? found.filter((c) => c.vehicles.length > 0) : found;
      setList(next.map((c) => ({ id: c.id, name: c.name })));
      setAllVehicles(next.flatMap((c) => c.vehicles.map((v) => ({ id: v.id, client_id: c.id, label: v.label }))));
      setSearched(true);
      if (!next.some((c) => c.id === client)) setClient(required ? next[0]?.id ?? "" : "");
    });
  };

  return (
    <div className="space-y-3">
      {searchable && (
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">{labels.search}</span>
          <input
            type="search"
            value={query}
            onChange={(e) => runSearch(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }}
            className={select}
            autoComplete="off"
            data-testid="client-search"
          />
          <span className="mt-1.5 block text-xs text-graphite-500" aria-live="polite">
            {searching ? "…" : searched && list.length === 0 ? labels.empty : !searched && labels.more ? labels.more : ""}
          </span>
        </label>
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">{labels.client}</span>
          <select name="client_id" className={select} value={client} onChange={(e) => setClient(e.target.value)} required={required}>
            {!required && <option value="">{labels.none}</option>}
            {list.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">{labels.vehicle}</span>
          <select key={client} name="vehicle_id" className={select} defaultValue={vehicleList.some((v) => v.id === defaultVehicle) ? defaultVehicle : undefined} required={required}>
            {!required && <option value="">{labels.none}</option>}
            {vehicleList.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
}

/** Textos do seletor de cliente e veículo. */
export function pickerLabels(t: Dictionary["app"]["workshop"], shown: number, total?: number) {
  return {
    client: t.fields.client,
    vehicle: t.fields.vehicle,
    none: t.fields.none,
    search: t.list.pickerSearch,
    empty: t.list.pickerEmpty,
    more: total && total > shown ? fmt(t.list.pickerMore, { shown, total }) : undefined,
  };
}
