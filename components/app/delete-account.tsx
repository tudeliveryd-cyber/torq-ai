"use client";

import { useActionState, useState } from "react";
import { Trash2 } from "lucide-react";
import { deleteMyAccount, type DeleteState } from "@/app/actions/privacy";
import { Alert, Field, Input } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { fmt } from "@/lib/i18n/format";
import type { Dictionary } from "@/lib/i18n/dictionaries/pt";

export function DeleteAccount({ t, cancel }: { t: Dictionary["app"]["account"]; cancel: string }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState<DeleteState, FormData>(deleteMyAccount, {});
  if (!open)
    return (
      <Button type="button" variant="ghost" className="text-red-600 hover:bg-red-50" onClick={() => setOpen(true)}>
        <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        {t.deleteAccount}
      </Button>
    );
  return (
    <form action={action} className="space-y-4 rounded-lg border border-red-200 bg-red-50 p-5">
      <p className="text-sm text-red-800">{t.deleteHint}</p>
      {state.error && <Alert>{t.deleteErrors[state.error] ?? t.deleteErrors.generic}</Alert>}
      <input type="hidden" name="expected" value={t.deleteWord} />
      <Field label={fmt(t.deleteType, { word: t.deleteWord })}>
        <Input name="confirm" autoComplete="off" required className="bg-white" />
      </Field>
      <div className="flex gap-2">
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>{cancel}</Button>
        <SubmitButton className="bg-red-600 hover:bg-red-700">{t.deleteButton}</SubmitButton>
      </div>
    </form>
  );
}
