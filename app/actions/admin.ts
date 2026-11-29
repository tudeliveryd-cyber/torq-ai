"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin";

export interface AdminState {
  ok?: boolean;
  error?: string;
  message?: string;
}

const fail = (message: string): AdminState => ({ error: message });
const done = (paths: string[]): AdminState => {
  paths.forEach((p) => revalidatePath(p));
  return { ok: true };
};

const uuid = z.string().uuid();

export async function recordPayment(_: AdminState, fd: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const parsed = z
    .object({
      payment: uuid,
      method: z.enum(["transfer", "qr", "cash", "card", "pix"]),
      reference: z.string().trim().max(120).optional(),
      paidAt: z.string().optional(),
      amount: z.coerce.number().min(0).optional(),
      currency: z.enum(["USD", "PYG", "BRL"]).optional(),
    })
    .safeParse({
      payment: fd.get("payment"),
      method: fd.get("method"),
      reference: fd.get("reference") || undefined,
      paidAt: fd.get("paidAt") || undefined,
      amount: fd.get("amount") || undefined,
      currency: fd.get("currency") || undefined,
    });
  if (!parsed.success) return fail("Dados do pagamento inválidos.");
  const d = parsed.data;
  const { error } = await supabase.rpc("admin_record_payment", {
    p_payment: d.payment,
    p_method: d.method,
    p_reference: d.reference ?? null,
    p_paid_at: d.paidAt ? new Date(d.paidAt).toISOString() : new Date().toISOString(),
    p_amount: d.amount ?? null,
    p_currency: d.currency ?? null,
  });
  if (error) return fail(error.message.includes("payment_not_pending") ? "Esta cobrança não está mais pendente." : "Não foi possível registrar o pagamento.");
  // E-mail de confirmação ao cliente (só com RESEND_API_KEY; nunca bloqueia a confirmação)
  const { sendPaymentConfirmation } = await import("@/lib/email");
  await sendPaymentConfirmation(d.payment).catch(() => false);
  return done(["/admin", "/admin/cobrancas", "/admin/assinaturas", "/admin/usuarios"]);
}

export async function cancelPayment(id: string) {
  const { supabase } = await requireAdmin();
  if (!uuid.safeParse(id).success) return;
  await supabase.rpc("admin_cancel_payment", { p_payment: id });
  revalidatePath("/admin/cobrancas");
  revalidatePath("/admin/usuarios", "layout");
}

export async function grantPlan(_: AdminState, fd: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const parsed = z
    .object({
      user: uuid,
      plan: z.string().regex(/^[a-z0-9_]{2,40}$/),
      interval: z.enum(["month", "semester", "year"]),
      periods: z.coerce.number().int().min(1).max(36),
      note: z.string().trim().max(300).optional(),
    })
    .safeParse({ user: fd.get("user"), plan: fd.get("plan"), interval: fd.get("interval"), periods: fd.get("periods"), note: fd.get("note") || undefined });
  if (!parsed.success) return fail("Dados inválidos.");
  const d = parsed.data;
  const { error } = await supabase.rpc("admin_grant_plan", { p_user: d.user, p_plan: d.plan, p_interval: d.interval, p_periods: d.periods, p_note: d.note ?? null });
  if (error) return fail("Não foi possível alterar o plano.");
  return done(["/admin", "/admin/usuarios", `/admin/usuarios/${d.user}`, "/admin/assinaturas"]);
}

export async function cancelSubscriptionAdmin(id: string, immediate: boolean) {
  const { supabase } = await requireAdmin();
  if (!uuid.safeParse(id).success) return;
  await supabase.rpc("admin_cancel_subscription", { p_sub: id, p_immediate: immediate });
  revalidatePath("/admin/assinaturas");
  revalidatePath("/admin/usuarios", "layout");
}

export async function setSuspended(_: AdminState, fd: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const user = String(fd.get("user") ?? "");
  const suspended = fd.get("suspended") === "true";
  const reason = String(fd.get("reason") ?? "").slice(0, 300) || null;
  if (!uuid.safeParse(user).success) return fail("Usuário inválido.");
  const { error } = await supabase.rpc("admin_set_suspended", { p_user: user, p_suspended: suspended, p_reason: reason });
  if (error) return fail(error.message.includes("cannot_suspend_self") ? "Você não pode suspender a própria conta." : "Não foi possível alterar a conta.");
  return done([`/admin/usuarios/${user}`, "/admin/usuarios"]);
}

export async function setAccountType(_: AdminState, fd: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const user = String(fd.get("user") ?? "");
  const type = z.enum(["mechanic", "workshop"]).safeParse(fd.get("type"));
  if (!uuid.safeParse(user).success || !type.success) return fail("Dados inválidos.");
  const { error } = await supabase.rpc("admin_set_account_type", { p_user: user, p_type: type.data });
  if (error) return fail("Não foi possível alterar o tipo de conta.");
  return done([`/admin/usuarios/${user}`, "/admin/usuarios", "/admin"]);
}

export async function setSegment(_: AdminState, fd: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const user = String(fd.get("user") ?? "");
  const segment = z.enum(["light", "heavy"]).safeParse(fd.get("segment"));
  if (!uuid.safeParse(user).success || !segment.success) return fail("Dados inválidos.");
  const { error } = await supabase.rpc("admin_set_segment", { p_user: user, p_segment: segment.data });
  if (error) return fail("Não foi possível alterar o segmento.");
  return done([`/admin/usuarios/${user}`, "/admin/usuarios"]);
}

const planSchema = z.object({
  id: z.string().regex(/^[a-z0-9_]{2,40}$/),
  name: z.string().trim().min(2).max(40),
  price_monthly_usd: z.coerce.number().min(0).max(100000),
  price_yearly_usd: z.coerce.number().min(0).max(1000000),
  monthly_queries: z.string().trim(),
  max_vehicles: z.string().trim(),
  max_team_members: z.coerce.number().int().min(1).max(100),
});

export async function updatePlan(_: AdminState, fd: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const parsed = planSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return fail("Verifique os valores do plano.");
  const d = parsed.data;
  const limit = (v: string) => (v === "" ? null : Math.max(0, Math.round(Number(v))));
  if (d.id !== "free" && !["mechanic", "workshop"].some((k) => fd.get(`type_${k}`) === "on")) return fail("Marque pelo menos um tipo de conta (Mecânico ou Oficina).");
  if ([d.monthly_queries, d.max_vehicles].some((v) => v !== "" && Number.isNaN(Number(v)))) return fail("Limites devem ser números ou ficar vazios (ilimitado).");
  const { error } = await supabase
    .from("plans")
    .update({
      name: d.name,
      price_monthly_usd: d.price_monthly_usd,
      price_yearly_usd: d.price_yearly_usd,
      monthly_queries: limit(d.monthly_queries),
      max_vehicles: limit(d.max_vehicles),
      max_team_members: d.max_team_members,
      allow_media: fd.get("allow_media") === "on",
      allow_reports: fd.get("allow_reports") === "on",
      allow_workshop: fd.get("allow_workshop") === "on",
      allow_heavy: fd.get("allow_heavy") === "on",
      segment: fd.get("segment") === "heavy" ? "heavy" : "light",
      // Para quem o plano é vendido (pelo menos um tipo)
      account_types: (["mechanic", "workshop"] as const).filter((k) => fd.get(`type_${k}`) === "on"),
      // "free" é o estado de conta sem plano: nunca aparece para venda
      active: d.id === "free" ? false : fd.get("active") === "on",
      // Página de preços (migração 17): só quando o formulário traz o campo
      ...(fd.has("has_listed") ? { public_listed: d.id !== "free" && fd.get("public_listed") === "on" } : {}),
    })
    .eq("id", d.id);
  if (error) return fail("Não foi possível salvar o plano.");
  return done(["/admin/planos", "/"]);
}

const packSchema = z.object({
  id: z.string().regex(/^[a-z0-9_]{2,40}$/),
  name: z.string().trim().min(2).max(60),
  diagnoses: z.coerce.number().int().min(1).max(10000),
  price_usd: z.coerce.number().positive().max(100000),
});

/** Pacotes de diagnósticos extras (migração 20). Só altera pedidos futuros. */
export async function updateQuotaPack(_: AdminState, fd: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const parsed = packSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return fail("Verifique os valores do pacote.");
  const d = parsed.data;
  const { error } = await supabase
    .from("quota_packs")
    .update({ name: d.name, diagnoses: d.diagnoses, price_usd: d.price_usd, active: fd.get("active") === "on" })
    .eq("id", d.id);
  if (error) return fail("Não foi possível salvar o pacote.");
  return done(["/admin/planos", "/conta/assinatura"]);
}

export async function updateBillingSettings(_: AdminState, fd: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const parsed = z
    .object({
      payment_instructions: z.string().max(3000),
      grace_days: z.coerce.number().int().min(0).max(60),
      renewal_notice_days: z.coerce.number().int().min(1).max(30),
      // Migração 17 (só quando o formulário traz os campos)
      followup_free_replies: z.coerce.number().int().min(0).max(200).optional(),
      followup_window_hours: z.coerce.number().int().min(1).max(720).optional(),
      ai_input_usd_per_m: z.coerce.number().min(0).max(1000).optional(),
      ai_output_usd_per_m: z.coerce.number().min(0).max(1000).optional(),
      ai_estimate_usd_per_diagnosis: z.coerce.number().min(0).max(100).optional(),
    })
    .safeParse(Object.fromEntries(fd));
  if (!parsed.success) return fail("Valores inválidos.");
  const values = Object.fromEntries(Object.entries(parsed.data).filter(([, v]) => v !== undefined));
  const { error } = await supabase.from("billing_settings").update({ ...values, updated_at: new Date().toISOString() }).eq("id", 1);
  if (error) return fail("Não foi possível salvar.");
  return done(["/admin/configuracoes"]);
}

/** Cotação do dólar em Guaranis (somente exibição de preços). Registra a data da atualização. */
export async function updatePygRate(_: AdminState, fd: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const raw = String(fd.get("pyg_per_usd") ?? "").replace(/\./g, "").replace(",", ".").trim();
  const parsed = z.coerce.number().min(1000).max(100000).safeParse(raw);
  if (!raw || !parsed.success) return fail("Informe a cotação em Guaranis por US$ 1 (ex.: 7300).");
  const { error } = await supabase
    .from("billing_settings")
    .update({ pyg_per_usd: parsed.data, pyg_rate_updated_at: new Date().toISOString() })
    .eq("id", 1);
  if (error) return fail("Não foi possível salvar a cotação. Confira se a migração 15 foi aplicada.");
  revalidatePath("/", "layout");
  return done(["/admin/configuracoes", "/admin/planos", "/"]);
}

export async function runBilling(): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc("admin_run_billing");
  if (error) return fail("A rotina falhou.");
  const r = data as Record<string, number>;
  // Lembretes de renovação por e-mail (só com RESEND_API_KEY configurada)
  const { sendRenewalReminders } = await import("@/lib/email");
  const reminders = await sendRenewalReminders().catch(() => 0);
  revalidatePath("/admin", "layout");
  return {
    ok: true,
    message: `Renovações geradas: ${r.renewal_charges} · em atraso: ${r.past_due} · bloqueadas: ${r.expired} · encerradas: ${r.ended} · pedidos expirados: ${r.stale_requests} · lembretes por e-mail: ${reminders}`,
  };
}

export async function updateTicket(_: AdminState, fd: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const parsed = z
    .object({ id: uuid, status: z.enum(["open", "answered", "closed"]), admin_note: z.string().max(2000).optional() })
    .safeParse({ id: fd.get("id"), status: fd.get("status"), admin_note: fd.get("admin_note") ?? undefined });
  if (!parsed.success) return fail("Dados inválidos.");
  const { error } = await supabase
    .from("support_tickets")
    .update({ status: parsed.data.status, admin_note: parsed.data.admin_note || null })
    .eq("id", parsed.data.id);
  if (error) return fail("Não foi possível salvar.");
  return done(["/admin/suporte", "/admin"]);
}

/** Especialidades da conta (migração 16). Grava com a chave do servidor, só depois de confirmar que quem pede é administrador. */
export async function setSpecialtiesAdmin(_: AdminState, fd: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const user = String(fd.get("user") ?? "");
  if (!uuid.safeParse(user).success) return fail("Dados inválidos.");
  const { parseSpecialties, segmentFor } = await import("@/lib/specialties");
  const specialties = parseSpecialties(fd.getAll("specialties"));
  if (!specialties.length) return fail("Marque pelo menos uma especialidade.");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return fail("Configuração do servidor incompleta (chave secreta do Supabase).");
  const { createClient } = await import("@supabase/supabase-js");
  const service = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await service.from("profiles").update({ specialties }).eq("id", user);
  if (error) {
    console.error("[TORQ AI] admin especialidades:", error.message);
    return fail("Não foi possível alterar as especialidades.");
  }
  // O segmento acompanha as especialidades (pesados quando há caminhões ou máquinas); o plano continua decidindo o acesso.
  await supabase.rpc("admin_set_segment", { p_user: user, p_segment: segmentFor(specialties) });
  return done([`/admin/usuarios/${user}`, "/admin/usuarios"]);
}
