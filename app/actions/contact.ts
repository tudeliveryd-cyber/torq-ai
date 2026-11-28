"use server";

import { verifyTurnstile } from "@/lib/turnstile";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";

export interface ContactState {
  ok?: boolean;
  email?: string;
  error?: "invalid" | "rate_limited" | "captcha" | "generic";
}

const schema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(160),
  topic: z.enum(["support", "billing", "workshop", "privacy", "other"]),
  subject: z.string().trim().min(3).max(160),
  message: z.string().trim().min(10).max(4000),
});

export async function submitContact(_: ContactState, fd: FormData): Promise<ContactState> {
  // Campo invisível: robôs costumam preenchê-lo
  if (String(fd.get("website") ?? "") !== "") return { ok: true, email: "" };
  const parsed = schema.safeParse(Object.fromEntries(["name", "email", "topic", "subject", "message"].map((k) => [k, String(fd.get(k) ?? "")])));
  if (!parsed.success) return { error: "invalid" };
  if (!isSupabaseConfigured) return { error: "generic" };
  if (!(await verifyTurnstile(fd))) return { error: "captcha" };
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_support_ticket", { p_name: d.name, p_email: d.email, p_topic: d.topic, p_subject: d.subject, p_message: d.message });
  if (error) {
    if (error.message.includes("rate_limited")) return { error: "rate_limited" };
    if (error.message.includes("invalid_email")) return { error: "invalid" };
    console.error("[TORQ AI] contato:", error.message);
    return { error: "generic" };
  }
  return { ok: true, email: d.email };
}
