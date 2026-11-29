"use client";

import { useRouter } from "next/navigation";
import { useActionState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { cancelSubscription, requestExtra, requestSubscription, resumeSubscription, type BillingState } from "@/app/actions/billing";
import { ConfirmDelete } from "@/components/app/confirm-delete";
import { Alert } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import type { Dictionary } from "@/lib/i18n/dictionaries/pt";

type T = Dictionary["app"]["billing"];

export function RequestForm({ t, plan, interval }: { t: T; plan: string; interval: "month" | "semester" | "year" }) {
  const router = useRouter();
  const [state, action] = useActionState<BillingState, FormData>(async (prev, fd) => {
    const res = await requestSubscription(prev, fd);
    if (res.ok) router.replace("/conta/assinatura");
    return res;
  }, {});
  return (
    <form action={action} className="mt-5 space-y-3">
      <input type="hidden" name="plan" value={plan} />
      <input type="hidden" name="interval" value={interval} />
      {state.error && <Alert>{t.errors[state.error] ?? t.errors.generic}</Alert>}
      <SubmitButton>{t.requestButton}</SubmitButton>
    </form>
  );
}

export function BillingActions({ t, common, mode }: { t: T; common: Dictionary["app"]["common"]; mode: "cancel" | "resume" | "cancelRequest" }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  if (mode === "resume") {
    return (
      <Button type="button" variant="secondary" disabled={pending} onClick={() => start(async () => { await resumeSubscription(); router.refresh(); })}>
        {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        {t.resume}
      </Button>
    );
  }
  return (
    <ConfirmDelete
      label={mode === "cancel" ? t.cancel : t.cancelRequest}
      confirmLabel={mode === "cancel" ? t.cancel : t.cancelRequest}
      cancelLabel={common.cancel}
      warning={mode === "cancel" ? t.cancelWarn : undefined}
      action={async () => {
        await cancelSubscription();
        router.refresh();
      }}
    />
  );
}

export function ExtraForm({ t, pack, label }: { t: T; pack: string; label: string }) {
  const router = useRouter();
  const [state, action] = useActionState<BillingState, FormData>(async (prev, fd) => {
    const res = await requestExtra(prev, fd);
    if (res.ok) router.refresh();
    return res;
  }, {});
  return (
    <form action={action} className="mt-4 space-y-2">
      <input type="hidden" name="pack" value={pack} />
      {state.error && <Alert>{t.extras.errors[state.error] ?? t.extras.errors.generic}</Alert>}
      <SubmitButton className="w-full" data-testid={`extra-buy-${pack}`}>{label}</SubmitButton>
    </form>
  );
}
