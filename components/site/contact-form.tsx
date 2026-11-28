"use client";

import { useActionState } from "react";
import { useKeepFormValues } from "@/lib/use-keep-form-values";
import { submitContact, type ContactState } from "@/app/actions/contact";
import { Alert, Field, Input, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Turnstile } from "@/components/site/turnstile";
import { fmt } from "@/lib/i18n/format";
import type { Dictionary } from "@/lib/i18n/dictionaries/pt";

export function ContactForm({ t, defaults }: { t: Dictionary["contact"]; defaults: { name?: string; email?: string; topic?: string } }) {
  const [state, action] = useActionState<ContactState, FormData>(submitContact, {});
  const keep = useKeepFormValues(Boolean(state.error), state);
  if (state.ok) return <Alert tone="success">{fmt(t.sent, { email: state.email ?? "" })}</Alert>;
  return (
    <form ref={keep.ref} onSubmit={keep.onSubmit} action={action} className="space-y-5">
      {state.error && <Alert>{t.errors[state.error] ?? t.errors.generic}</Alert>}
      <div className="hidden" aria-hidden="true">
        <label>
          Website
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t.name}>
          <Input name="name" required minLength={2} maxLength={120} defaultValue={defaults.name} autoComplete="name" />
        </Field>
        <Field label={t.email}>
          <Input name="email" type="email" required maxLength={160} defaultValue={defaults.email} autoComplete="email" />
        </Field>
      </div>
      <Field label={t.topic}>
        <Select name="topic" defaultValue={defaults.topic && defaults.topic in t.topics ? defaults.topic : "support"}>
          {Object.entries(t.topics).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </Select>
      </Field>
      <Field label={t.subject}>
        <Input name="subject" required minLength={3} maxLength={160} />
      </Field>
      <Field label={t.message}>
        <textarea name="message" required minLength={10} maxLength={4000} rows={6} className="w-full rounded-lg border border-mist-200 bg-white px-3 py-2.5 text-[15px] outline-none focus:border-brand" />
      </Field>
      <Turnstile />
      <SubmitButton pendingLabel={t.sending}>{t.send}</SubmitButton>
    </form>
  );
}
