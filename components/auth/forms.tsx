"use client";

import { PasswordInput } from "@/components/ui/password-input";
import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { useKeepFormValues } from "@/lib/use-keep-form-values";
import clsx from "clsx";
import { Bike, Building2, Car, Check, MailCheck, Tractor, Truck, Wrench, type LucideIcon } from "lucide-react";
import { SPECIALTIES, segmentFor, type Specialty } from "@/lib/specialties";

const LAST_LOGIN_KEY = "torq-ultimo-login";
const SPECIALTY_ICONS: Record<Specialty, LucideIcon> = { motos: Bike, carros: Car, caminhoes: Truck, maquinas: Tractor };
import { requestPasswordReset, signIn, signUp, updatePassword, type AuthState } from "@/app/actions/auth";
import { Alert, Field, Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Turnstile } from "@/components/site/turnstile";
import { ButtonLink } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { fmt } from "@/lib/i18n/format";
import type { Dictionary } from "@/lib/i18n/dictionaries/pt";

type T = Dictionary["auth"];

function GoogleButton({ t, next }: { t: T; next: string }) {
  const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    if (error) setBusy(false);
  }
  return (
    <>
      <button
        type="button"
        onClick={go}
        disabled={busy}
        className="flex h-11 w-full items-center justify-center gap-3 rounded-lg border border-mist-200 text-[15px] font-medium transition-colors hover:bg-mist disabled:opacity-60"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
          <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.7Z" />
          <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24Z" />
          <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1Z" />
          <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9Z" />
        </svg>
        {t.google}
      </button>
      <div className="my-6 flex items-center gap-3 text-xs uppercase tracking-wider text-graphite-500">
        <span className="h-px flex-1 bg-mist-200" />
        {t.or}
        <span className="h-px flex-1 bg-mist-200" />
      </div>
    </>
  );
}

export function LoginForm({ t, next, google, linkError, sessionEnded }: { t: T; next: string; google: boolean; linkError?: boolean; sessionEnded?: boolean }) {
  const [state, action] = useActionState<AuthState, FormData>(signIn, {});
  // Lembra o último e-mail ou usuário neste aparelho (nunca a senha): depois de sair, é só tocar na senha
  const idRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    try {
      const last = localStorage.getItem(LAST_LOGIN_KEY);
      if (last && idRef.current && !idRef.current.value) idRef.current.value = last;
    } catch {}
  }, []);
  return (
    <>
      {google && <GoogleButton t={t} next={next} />}
      <form
        action={action}
        className="space-y-5"
        noValidate
        onSubmit={() => {
          try {
            const v = idRef.current?.value.trim();
            if (v) localStorage.setItem(LAST_LOGIN_KEY, v.slice(0, 200));
          } catch {}
        }}
      >
        <input type="hidden" name="next" value={next} />
        {state.error && <Alert>{t.errors[state.error]}</Alert>}
        {!state.error && linkError && <Alert>{t.errors.linkInvalid}</Alert>}
        {!state.error && !linkError && sessionEnded && (
          <p className="rounded-lg border border-accent/40 bg-accent/10 px-4 py-3 text-sm text-graphite" role="status" data-testid="session-ended">
            {t.login.sessionEnded}
          </p>
        )}
        <Field label={t.login.loginId}>
          <Input ref={idRef} name="email" type="text" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required defaultValue={state.email} data-testid="login-id" />
        </Field>
        <Field label={t.password}>
          <PasswordInput name="password" autoComplete="current-password" required />
        </Field>
        <div className="flex justify-end">
          <Link href={t.paths.recover} className="tap text-sm text-brand hover:text-brand-dark">
            {t.login.forgot}
          </Link>
        </div>
        <SubmitButton size="lg" className="w-full">
          {t.login.submit}
        </SubmitButton>
      </form>
    </>
  );
}

export function SignupForm({
  t,
  google,
  next = "/painel",
  defaultType = "mechanic",
  defaultSegment = "light",
}: {
  t: T;
  google: boolean;
  next?: string;
  defaultType?: "mechanic" | "workshop";
  defaultSegment?: "light" | "heavy";
}) {
  const [state, action] = useActionState<AuthState, FormData>(signUp, {});
  const keep = useKeepFormValues(Boolean(state.error), state);
  const [type, setType] = useState<"mechanic" | "workshop">(defaultType);
  const [specs, setSpecs] = useState<Specialty[]>(defaultSegment === "heavy" ? ["caminhoes", "maquinas"] : ["motos", "carros"]);

  if (state.ok) {
    return (
      <div className="text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-brand-soft text-brand">
          <MailCheck className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
        </span>
        <h2 className="mt-4 text-lg font-semibold">{t.checkEmail.title}</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-graphite-600">{fmt(t.checkEmail.text, { email: state.email ?? "" })}</p>
      </div>
    );
  }

  return (
    <>
      {google && <GoogleButton t={t} next={next} />}
      <form ref={keep.ref} onSubmit={keep.onSubmit} action={action} className="space-y-5" noValidate>
        <input type="hidden" name="next" value={next} />
        {state.error && <Alert>{t.errors[state.error]}</Alert>}
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">{t.signup.accountType}</legend>
          <div className="grid grid-cols-2 gap-3">
            {(
              [
                { value: "mechanic", label: t.signup.mechanic, hint: t.signup.mechanicHint, Icon: Wrench },
                { value: "workshop", label: t.signup.workshop, hint: t.signup.workshopHint, Icon: Building2 },
              ] as const
            ).map(({ value, label, hint, Icon }) => (
              <label
                key={value}
                className={clsx(
                  "cursor-pointer rounded-lg border p-3.5 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand/40",
                  type === value ? "border-brand bg-brand-soft/60" : "border-mist-200 hover:border-graphite-500",
                )}
              >
                <input type="radio" name="accountType" value={value} checked={type === value} onChange={() => setType(value)} className="sr-only" />
                <Icon className={clsx("h-5 w-5", type === value ? "text-brand" : "text-graphite-600")} strokeWidth={1.75} aria-hidden="true" />
                <span className="mt-2 block text-sm font-semibold">{label}</span>
                <span className="mt-0.5 block text-xs leading-snug text-graphite-500">{hint}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset data-testid="signup-specialties">
          <legend className="mb-1 text-sm font-medium">{t.signup.specialties}</legend>
          <p className="mb-2 text-xs text-graphite-500">{t.signup.specialtiesHint}</p>
          {/* Segmento compatível (leves/pesados), calculado a partir das especialidades */}
          <input type="hidden" name="segment" value={segmentFor(specs)} />
          <input type="hidden" name="specialtiesForm" value="1" />
          <div className="grid grid-cols-2 gap-3">
            {SPECIALTIES.map((value) => {
              const Icon = SPECIALTY_ICONS[value];
              const on = specs.includes(value);
              return (
                <label
                  key={value}
                  className={clsx(
                    "relative cursor-pointer rounded-lg border p-3.5 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand/40",
                    on ? "border-brand bg-brand-soft/60" : "border-mist-200 hover:border-graphite-500",
                  )}
                >
                  <input
                    type="checkbox"
                    name="specialties"
                    value={value}
                    checked={on}
                    onChange={() => setSpecs((cur) => (cur.includes(value) ? cur.filter((x) => x !== value) : SPECIALTIES.filter((x) => x === value || cur.includes(x))))}
                    className="sr-only"
                  />
                  {on && <Check className="absolute right-2.5 top-2.5 h-4 w-4 text-brand" strokeWidth={2.25} aria-hidden="true" />}
                  <Icon className={clsx("h-5 w-5", on ? "text-brand" : "text-graphite-600")} strokeWidth={1.75} aria-hidden="true" />
                  <span className="mt-2 block text-sm font-semibold">{t.signup.specialtyNames[value]}</span>
                  <span className="mt-0.5 block text-xs leading-snug text-graphite-500">{t.signup.specialtyHints[value]}</span>
                </label>
              );
            })}
          </div>
          {segmentFor(specs) === "heavy" && <p className="mt-2 text-xs font-medium text-brand">{t.signup.heavyPlanNote}</p>}
        </fieldset>
        <Field label={t.signup.fullName}>
          <Input name="fullName" autoComplete="name" required maxLength={120} />
        </Field>
        <Field label={t.email}>
          <Input name="email" type="email" autoComplete="email" inputMode="email" required defaultValue={state.email} />
        </Field>
        <Field label={t.password} hint={t.signup.passwordHint}>
          <PasswordInput name="password" autoComplete="new-password" minLength={8} required />
        </Field>
        <Turnstile />
        <SubmitButton size="lg" className="w-full">
          {t.signup.submit}
        </SubmitButton>
        <p className="text-center text-xs leading-relaxed text-graphite-500">
          {t.signup.legal}{" "}
          <Link href={t.paths.terms} className="underline hover:text-graphite">{t.signup.terms}</Link> {t.signup.and}{" "}
          <Link href={t.paths.privacy} className="underline hover:text-graphite">{t.signup.privacy}</Link>.
        </p>
      </form>
    </>
  );
}

export function ForgotForm({ t }: { t: T }) {
  const [state, action] = useActionState<AuthState, FormData>(requestPasswordReset, {});
  if (state.ok) {
    return (
      <div className="space-y-6">
        <Alert tone="success">{t.forgot.sent}</Alert>
        <ButtonLink href={t.paths.login} variant="secondary" className="w-full">{t.forgot.back}</ButtonLink>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-5" noValidate>
      {state.error && <Alert>{t.errors[state.error]}</Alert>}
      <Field label={t.email}>
        <Input name="email" type="email" autoComplete="email" inputMode="email" required defaultValue={state.email} />
      </Field>
      <SubmitButton size="lg" className="w-full">{t.forgot.submit}</SubmitButton>
    </form>
  );
}

export function ResetForm({ t, continueLabel, askCurrent = false }: { t: T; continueLabel: string; askCurrent?: boolean }) {
  const [state, action] = useActionState<AuthState, FormData>(updatePassword, {});
  if (state.ok) {
    return (
      <div className="space-y-6">
        <Alert tone="success">{t.reset.saved}</Alert>
        <ButtonLink href="/painel" className="w-full">{continueLabel}</ButtonLink>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-5" noValidate>
      {state.error && <Alert>{t.errors[state.error]}</Alert>}
      {askCurrent && (
        <Field label={t.reset.current} hint={t.reset.currentHint}>
          <PasswordInput name="current" autoComplete="current-password" required />
        </Field>
      )}
      <Field label={t.reset.password} hint={t.signup.passwordHint}>
        <PasswordInput name="password" autoComplete="new-password" minLength={8} required />
      </Field>
      <Field label={t.reset.confirm}>
        <PasswordInput name="confirm" autoComplete="new-password" minLength={8} required />
      </Field>
      <SubmitButton size="lg" className="w-full">{t.reset.submit}</SubmitButton>
    </form>
  );
}
