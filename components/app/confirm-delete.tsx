"use client";

import { useState, useTransition } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Botão de exclusão em dois passos (sem diálogo do navegador). */
export function ConfirmDelete({
  action,
  label,
  confirmLabel,
  cancelLabel,
  warning,
  startArmed = false,
  onCancel,
}: {
  action: () => Promise<unknown>;
  label: string;
  confirmLabel: string;
  cancelLabel: string;
  warning?: string;
  startArmed?: boolean;
  onCancel?: () => void;
}) {
  const [armed, setArmed] = useState(startArmed);
  const [pending, start] = useTransition();

  if (!armed) {
    return (
      <Button type="button" variant="ghost" size="sm" onClick={() => setArmed(true)} className="text-red-600 hover:bg-red-50">
        <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        {label}
      </Button>
    );
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-red-200 bg-red-50 p-4 sm:flex-row sm:items-center">
      {warning && <p className="flex-1 text-sm text-red-800">{warning}</p>}
      <div className="flex gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={() => { setArmed(false); onCancel?.(); }} disabled={pending}>
          {cancelLabel}
        </Button>
        <Button
          type="button"
          size="sm"
          className="bg-red-600 hover:bg-red-700"
          disabled={pending}
          onClick={() => start(async () => void (await action()))}
        >
          {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {confirmLabel}
        </Button>
      </div>
    </div>
  );
}
