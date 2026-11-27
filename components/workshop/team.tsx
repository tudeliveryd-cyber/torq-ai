"use client";

import { addMember, leaveWorkshop, removeMember } from "@/app/actions/workshop";
import { Field, Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { ConfirmDelete } from "@/components/app/confirm-delete";
import { ActionButton, WsForm } from "@/components/workshop/ui";
import type { Dictionary } from "@/lib/i18n/dictionaries/pt";

type W = Dictionary["app"]["workshop"];

export function AddMemberForm({ t }: { t: W }) {
  return (
    <WsForm action={addMember} errors={t.errors} saved={t.saved} resetOnSuccess>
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
