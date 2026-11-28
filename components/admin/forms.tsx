"use client";

import { useRouter } from "next/navigation";
import { Fragment, useActionState, useState, useTransition, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { Alert } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import type { AdminState } from "@/app/actions/admin";

/** Formulário administrativo com mensagem de sucesso/erro. */
export function AdminForm({
  action,
  submitLabel,
  children,
  className,
  successText = "Salvo.",
  variant,
  okHref,
}: {
  action: (state: AdminState, fd: FormData) => Promise<AdminState>;
  submitLabel: string;
  children: ReactNode;
  className?: string;
  successText?: string;
  variant?: "primary" | "secondary";
  /** Endereço para abrir após sucesso (quando o formulário some depois da ação). */
  okHref?: string;
}) {
  const router = useRouter();
  const [state, formAction] = useActionState<AdminState & { saves?: number }, FormData>(async (prev, fd) => {
    const res = await action(prev, fd);
    if (res.ok && okHref) router.replace(okHref);
    else if (res.ok) router.refresh();
    return { ...res, saves: (prev.saves ?? 0) + (res.ok ? 1 : 0) };
  }, {});
  return (
    <form action={formAction} className={className ?? "space-y-4"}>
      {/* Depois de salvar, o React volta os campos aos valores da montagem; remontar mostra os valores salvos */}
      <Fragment key={state.saves ?? 0}>{children}</Fragment>
      {state.error && <Alert>{state.error}</Alert>}
      {state.ok && <Alert tone="success">{state.message ?? successText}</Alert>}
      <SubmitButton variant={variant}>{submitLabel}</SubmitButton>
    </form>
  );
}

/** Botão que executa uma ação com confirmação em dois passos. */
export function ConfirmAction({
  label,
  confirmLabel,
  action,
  danger,
}: {
  label: string;
  confirmLabel: string;
  action: () => Promise<unknown>;
  danger?: boolean;
}) {
  const router = useRouter();
  const [armed, setArmed] = useState(false);
  const [pending, start] = useTransition();
  if (!armed) {
    return (
      <Button type="button" size="sm" variant="ghost" className={danger ? "text-red-600 hover:bg-red-50" : undefined} onClick={() => setArmed(true)}>
        {label}
      </Button>
    );
  }
  return (
    <span className="inline-flex gap-2">
      <Button type="button" size="sm" variant="ghost" onClick={() => setArmed(false)} disabled={pending}>
        Voltar
      </Button>
      <Button
        type="button"
        size="sm"
        className={danger ? "bg-red-600 hover:bg-red-700" : undefined}
        disabled={pending}
        onClick={() =>
          start(async () => {
            await action();
            setArmed(false);
            router.refresh();
          })
        }
      >
        {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        {confirmLabel}
      </Button>
    </span>
  );
}

/** Executa uma ação sem formulário e mostra o resultado. */
export function RunAction({ label, action }: { label: string; action: () => Promise<AdminState> }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<AdminState | null>(null);
  return (
    <div className="space-y-3">
      <Button
        type="button"
        variant="secondary"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setResult(await action());
            router.refresh();
          })
        }
      >
        {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        {label}
      </Button>
      {result?.error && <Alert>{result.error}</Alert>}
      {result?.ok && <Alert tone="success">{result.message ?? "Concluído."}</Alert>}
    </div>
  );
}
