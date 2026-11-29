"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient, requireUser } from "@/lib/supabase/server";
import { BILLING_INTERVALS, PAID_PLANS } from "@/lib/config/plans";

export interface BillingState {
  ok?: boolean;
  error?: string;
}

const requestSchema = z.object({ plan: z.enum(PAID_PLANS), interval: z.enum(BILLING_INTERVALS) });

function errorCode(message?: string) {
  if (!message) return "generic";
  for (const code of ["already_subscribed", "plan_not_for_account", "plan_not_for_segment", "invalid_plan"]) if (message.includes(code)) return code;
  return "generic";
}

export async function requestSubscription(_: BillingState, formData: FormData): Promise<BillingState> {
  await requireUser("/conta/assinatura");
  const parsed = requestSchema.safeParse({ plan: formData.get("plan"), interval: formData.get("interval") });
  if (!parsed.success) return { error: "invalid_plan" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("subscription_request", { p_plan: parsed.data.plan, p_interval: parsed.data.interval });
  if (error) return { error: errorCode(error.message) };
  revalidatePath("/conta/assinatura");
  return { ok: true };
}

export async function cancelSubscription() {
  await requireUser("/conta/assinatura");
  const supabase = await createClient();
  await supabase.rpc("subscription_cancel");
  revalidatePath("/conta/assinatura");
  revalidatePath("/", "layout");
}

export async function resumeSubscription() {
  await requireUser("/conta/assinatura");
  const supabase = await createClient();
  await supabase.rpc("subscription_resume");
  revalidatePath("/conta/assinatura");
}
