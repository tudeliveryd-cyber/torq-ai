"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RotateCcw, Trash2, Undo2 } from "lucide-react";
import { Alert } from "@/components/ui/field";
import { deleteVisit, restoreVisit, undoVisitChange } from "@/app/actions/sales";
import type { AdminState } from "@/app/actions/admin";

const btn = "inline-flex h-10 items-center gap-1.5 rounded-lg px-3.5 text-sm font-semibold disabled:opacity-60";

function useRun() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [res, setRes] = useState<AdminState | null>(null);
  const run = (fn: () => Promise<AdminState>, after?: () => void) =>
    start(async () => {
      const r = await fn();
      setRes(r);
      if (r.ok) after?.();
      router.refresh();
    });
  return { pending, res, run };
}

/** Excluir com confirmação (e motivo opcional). A visita vai para "Excluídas" e pode voltar. */
export function DeleteVisitButton({ id, done }: { id: string; done: boolean }) {
  const [armed, setArmed] = useState(false);
  const [reason, setReason] = useState("");
  const { pending, res, run } = useRun();
  if (!armed)
    return (
      <span className="inline-flex flex-col items-end gap-1">
        <button type="button" onClick={() => setArmed(true)} className={`${btn} text-red-600 hover:bg-red-50`} data-testid="visit-delete">
          <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Excluir
        </button>
        {res?.ok && <span className="text-xs text-emerald-700">{res.message}</span>}
      </span>
    );
  return (
    <div className="w-full space-y-3 rounded-xl border border-red-200 bg-red-50/60 p-4" data-testid="visit-delete-confirm">
      <p className="text-sm font-semibold text-red-900">Excluir esta visita da agenda?</p>
      <p className="text-sm text-red-900/80">
        {done
          ? "Ela já foi realizada: sai da agenda, mas continua no histórico do cliente e no relatório."
          : "Ela sai da agenda e do link do vendedor. Fica em Excluídas e você pode restaurar ou desfazer quando quiser."}
      </p>
      <input
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        maxLength={300}
        placeholder="Motivo (opcional)"
        className="block h-11 w-full rounded-lg border border-mist-200 bg-white px-3.5 text-[16px]"
        data-testid="visit-delete-reason"
      />
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setArmed(false)} disabled={pending} className={`${btn} border border-mist-200 bg-white text-graphite`}>
          Voltar
        </button>
        <button type="button" disabled={pending} onClick={() => run(() => deleteVisit(id, reason), () => setArmed(false))} className={`${btn} bg-red-600 text-white hover:bg-red-700`} data-testid="visit-delete-yes">
          {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />} Sim, excluir
        </button>
      </div>
      {res?.error && <Alert>{res.error}</Alert>}
    </div>
  );
}

export function RestoreVisitButton({ id }: { id: string }) {
  const { pending, res, run } = useRun();
  return (
    <span className="inline-flex flex-col gap-1">
      <button type="button" disabled={pending} onClick={() => run(() => restoreVisit(id))} className={`${btn} bg-graphite text-white`} data-testid="visit-restore">
        {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <RotateCcw className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />} Restaurar na agenda
      </button>
      {res?.error && <span className="text-xs text-red-700">{res.error}</span>}
    </span>
  );
}

/** Desfazer a última alteração, com confirmação mostrando o que vai voltar. */
export function UndoVisitButton({ id, what }: { id: string; what: string }) {
  const [armed, setArmed] = useState(false);
  const { pending, res, run } = useRun();
  return (
    <div className="space-y-2">
      {!armed ? (
        <button type="button" onClick={() => setArmed(true)} className={`${btn} border border-mist-200 bg-white text-graphite hover:border-graphite-500`} data-testid="visit-undo">
          <Undo2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Desfazer última alteração
        </button>
      ) : (
        <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3" data-testid="visit-undo-confirm">
          <p className="text-sm text-amber-900">
            Voltar como estava antes: <b>{what}</b>. A etapa do negócio no funil não muda.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setArmed(false)} disabled={pending} className={`${btn} border border-mist-200 bg-white text-graphite`}>
              Voltar
            </button>
            <button type="button" disabled={pending} onClick={() => run(() => undoVisitChange(id), () => setArmed(false))} className={`${btn} bg-graphite text-white`} data-testid="visit-undo-yes">
              {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />} Sim, desfazer
            </button>
          </div>
        </div>
      )}
      {res?.error && <Alert>{res.error}</Alert>}
      {res?.ok && !armed && <Alert tone="success">{res.message}</Alert>}
    </div>
  );
}
