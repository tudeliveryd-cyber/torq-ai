"use client";

import { displayLogin, isUsernameEmail } from "@/lib/login-id";
import { useActionState } from "react";
import { useKeepFormValues } from "@/lib/use-keep-form-values";
import { updateAccount, type AccountState } from "@/app/actions/account";
import { Alert, Field, Input, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import type { Dictionary } from "@/lib/i18n/dictionaries/pt";
import type { Profile } from "@/lib/supabase/types";

export function AccountForm({
  t,
  auth,
  common,
  profile,
  email,
}: {
  t: Dictionary["app"]["account"];
  auth: Dictionary["auth"];
  common: Dictionary["app"]["common"];
  profile: Profile;
  email: string;
}) {
  const [state, action] = useActionState<AccountState, FormData>(updateAccount, {});
  const keep = useKeepFormValues(Boolean(state.error), state);
  return (
    <form ref={keep.ref} onSubmit={keep.onSubmit} action={action} className="space-y-5" noValidate>
      {state.ok && <Alert tone="success">{t.saved}</Alert>}
      {state.error === "name" && <Alert>{auth.errors.nameRequired}</Alert>}
      {state.error === "generic" && <Alert>{auth.errors.generic}</Alert>}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field label={t.fullName}>
          <Input name="fullName" defaultValue={profile.full_name} maxLength={120} autoComplete="name" required />
        </Field>
        <Field label={isUsernameEmail(email) ? t.usernameLabel : t.email}>
          <Input value={displayLogin(email)} disabled readOnly />
        </Field>
        <Field label={t.accountType} hint={t.accountTypeHint}>
          <Input value={t.accountTypes[profile.account_type] ?? t.accountTypes.mechanic} disabled readOnly />
        </Field>
        <Field label={t.segment}>
          <Input value={t.segments[profile.segment ?? "light"]} disabled readOnly />
        </Field>
        <Field label={t.language}>
          <Select name="locale" defaultValue={profile.locale}>
            <option value="pt">{t.languages.pt}</option>
            <option value="es">{t.languages.es}</option>
          </Select>
        </Field>
      </div>
      <div className="flex justify-end border-t border-mist-200 pt-5">
        <SubmitButton pendingLabel={common.saving}>{common.save}</SubmitButton>
      </div>
    </form>
  );
}
