"use client";

import { addMember, cancelInvite, leaveWorkshop, removeMember, respondInvite } from "@/app/actions/workshop";
import { useState } from "react";
import { Field, Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { ConfirmDelete } from "@/components/app/confirm-delete";
import { ActionButton, WsForm } from "@/components/workshop/ui";
import type { Dictionary } from "@/lib/i18n/dictionaries/pt";

type W = Dictionary["app"]["workshop"];

export function AddMemberForm({ t }: { t: W }) {
  return (
    <WsForm action={addMember} errors={t.errors} saved={t.settings.inviteSent} resetOnSuccess>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <Field label={t.fields.memberEmail} className="flex-1">
          <Input name="email" type="email" required maxLength={120} autoComplete="off" />
        </Field>
        <SubmitButton className="sm:mb-0">{t.settings.addMember}</SubmitButton>
      </div>
    </WsForm>
  );
}

export function RemoveMemberButton({ userId, label }: { userId: string; label: string }) {
  return (
    <ActionButton run={() => removeMember(userId)} className="text-red-600 hover:bg-red-50">
      {label}
    </ActionButton>
  );
}

export function LeaveWorkshop({ label, confirm, cancel }: { label: string; confirm: string; cancel: string }) {
  return <ConfirmDelete action={() => leaveWorkshop()} label={label} confirmLabel={confirm} cancelLabel={cancel} />;
}

export function CancelInviteButton({ id, label }: { id: string; label: string }) {
  return (
    <ActionButton run={() => cancelInvite(id)} className="text-red-600 hover:bg-red-50">
      {label}
    </ActionButton>
  );
}

/** Convite recebido: aceitar ou recusar (aparece no painel de quem foi convidado). */
export function InviteResponse({ id, accept, decline, errors }: { id: string; accept: string; decline: string; errors: Record<string, string> }) {
  const [error, setError] = useState<string | null>(null);
  const run = (yes: boolean) => async () => {
    const res = await respondInvite(id, yes);
    setError(res.error ? errors[res.error] ?? errors.generic : null);
  };
  return (
    <div className="space-y-2">
      {error && <p className="text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <ActionButton run={run(true)} variant="primary">{accept}</ActionButton>
        <ActionButton run={run(false)} variant="secondary">{decline}</ActionButton>
      </div>
    </div>
  );
}
