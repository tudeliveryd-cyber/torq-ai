"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin";

export interface AdminState {
  ok?: boolean;
  error?: string;
  message?: string;
  /** Contas criadas pelo administrador: link para o cliente criar a senha e mensagem pronta. */
  link?: string;
  waText?: string;
  waPhone?: string;
  waCountry?: string;
  userId?: string;
}

const fail = (message: string): AdminState => ({ error: message });
const done = (paths: string[]): AdminState => {
  paths.forEach((p) => revalidatePath(p));
  return { ok: true };
};

const uuid = z.string().uuid();


/** Prazo do plano: meses/semestres/anos (com quantidade) ou um teste de N dias que trava sozinho no fim. */
const durationSchema = z.enum(["d7", "d15", "d30", "month", "semester", "year"]);
async function applyPlan(supabase: Awaited<ReturnType<typeof requireAdmin>>["supabase"], user: string, plan: string, duration: z.infer<typeof durationSchema>, periods: number, note: string | null) {
  const trialDays = duration.startsWith("d") ? Number(duration.slice(1)) : 0;
  const { data: sub, error } = await supabase.rpc("admin_grant_plan", { p_user: user, p_plan: plan, p_interval: trialDays ? "month" : duration, p_periods: trialDays ? 1 : periods, p_note: note ?? (trialDays ? `Teste de ${trialDays} dias` : null) });
  if (error) return false;
  if (trialDays && sub) {
    // Teste: termina no dia certo e não entra em carência (o plano sai assim que vence)
    const { adminClient } = await import("@/lib/supabase/admin");
    const admin = adminClient();
    if (!admin) return false;
    const end = new Date(Date.now() + trialDays * 86400000).toISOString();
    const { error: e1 } = await admin.from("subscriptions").update({ current_period_end: end, cancel_at_period_end: true }).eq("id", sub as string);
    await admin.from("payments").update({ period_end: end }).eq("subscription_id", sub as string);
    if (e1) return false;
  }
  return true;
}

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
      interval: durationSchema,
      periods: z.coerce.number().int().min(1).max(36),
      note: z.string().trim().max(300).optional(),
    })
    .safeParse({ user: fd.get("user"), plan: fd.get("plan"), interval: fd.get("interval"), periods: fd.get("periods") || 1, note: fd.get("note") || undefined });
  if (!parsed.success) return fail("Dados inválidos.");
  const d = parsed.data;
  if (!(await applyPlan(supabase, d.user, d.plan, d.plan === "free" ? "month" : d.interval, d.periods, d.note ?? null))) return fail("Não foi possível alterar o plano.");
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

/**
 * Cria a conta do cliente sem ele precisar se cadastrar: nome e e-mail (já confirmado), tipo,
 * especialidades e, se quiser, o plano. O cliente recebe um link para criar a própria senha.
 */
export async function createCustomer(_: AdminState, fd: FormData): Promise<AdminState> {
  const { supabase, user: me } = await requireAdmin();
  // Cliente sem e-mail: entra com usuário e senha (o login interno usa um endereço que nunca recebe mensagens)
  const { usernameEmail, usernameSchema } = await import("@/lib/login-id");
  const usernameMode = fd.get("login_mode") === "username";
  const uParsed = usernameMode ? usernameSchema.safeParse(fd.get("username")) : null;
  if (usernameMode && !uParsed?.success) return fail("Usuário inválido: use de 3 a 30 letras, números, ponto ou hífen, sem espaços (ex.: procar).");
  const username = uParsed?.success ? uParsed.data : null;
  if (usernameMode && String(fd.get("password") ?? "").length < 8) return fail("Sem e-mail, a senha é obrigatória (mínimo 8 caracteres).");
  const parsed = z
    .object({
      name: z.string().trim().min(2).max(120),
      email: z.string().trim().toLowerCase().email().max(200),
      phone: z.string().trim().max(30).optional(),
      country: z.enum(["PY", "BR", "AR", "UY", "BO"]).catch("PY"),
      locale: z.enum(["es", "pt"]).catch("es"),
      type: z.enum(["mechanic", "workshop"]).catch("workshop"),
      password: z.string().min(8).max(72).optional(),
      plan: z.string().regex(/^[a-z0-9_]{2,40}$/).optional(),
      interval: durationSchema.catch("d15"),
      periods: z.coerce.number().int().min(1).max(36).catch(1),
    })
    .safeParse({
      name: fd.get("name"),
      email: usernameMode ? usernameEmail(username ?? "x") : fd.get("email"),
      phone: fd.get("phone") || undefined,
      country: fd.get("country"),
      locale: fd.get("locale"),
      type: fd.get("type"),
      password: fd.get("password") || undefined,
      plan: fd.get("plan") || undefined,
      interval: fd.get("interval"),
      periods: fd.get("periods"),
    });
  if (!parsed.success) {
    const f = parsed.error.issues[0]?.path[0];
    return fail(f === "name" ? "Informe o nome." : f === "email" ? "E-mail inválido." : f === "password" ? "A senha precisa ter pelo menos 8 caracteres." : "Dados inválidos.");
  }
  const d = parsed.data;
  const { parseSpecialties, segmentFor } = await import("@/lib/specialties");
  const specialties = parseSpecialties(fd.getAll("specialties"));
  if (!specialties.length) return fail("Marque pelo menos uma especialidade.");

  const { adminClient } = await import("@/lib/supabase/admin");
  const admin = adminClient();
  if (!admin) return fail("Configuração do servidor incompleta (chave secreta do Supabase).");
  const { data: created, error } = await admin.auth.admin.createUser({
    email: d.email,
    email_confirm: true,
    ...(d.password ? { password: d.password } : {}),
    user_metadata: { full_name: d.name, account_type: d.type, segment: segmentFor(specialties), locale: d.locale, specialties },
  });
  if (error || !created.user) {
    const m = `${error?.message ?? ""} ${(error as { code?: string } | null)?.code ?? ""}`.toLowerCase();
    if (m.includes("already") || m.includes("exists") || m.includes("registered")) return fail(usernameMode ? "Esse usuário já existe. Escolha outro (ex.: acrescente a cidade: procar.santarita)." : "Já existe uma conta com este e-mail. Procure o cliente na lista de usuários.");
    console.error("[TORQ AI] admin criar cliente:", error?.message);
    return fail("Não foi possível criar a conta.");
  }
  const id = created.user.id;
  let planNote = "";
  if (d.plan && d.plan !== "free") {
    const ok = await applyPlan(supabase, id, d.plan, d.interval, d.periods, null);
    if (!ok) planNote = " O plano não foi aplicado: aplique na página do cliente.";
    else if (d.interval.startsWith("d")) planNote = ` Plano liberado por ${d.interval.slice(1)} dias; depois trava sozinho.`;
  }
  // Oficina pronta: nome, telefone, cidade, especialidades e logo (precisa de conta Oficina com plano que inclui a área do taller)
  const shopName = String(fd.get("shop_name") ?? "").trim().slice(0, 120);
  const logoRaw = String(fd.get("logo_data") ?? "");
  let shopNote = "";
  if (shopName.length >= 2 && d.type === "workshop") {
    const opt = (k: string, n: number) => String(fd.get(k) ?? "").trim().slice(0, n) || null;
    const currency = d.country === "BR" ? "BRL" : d.country === "PY" ? "PYG" : "USD";
    const { data: shop, error: wErr } = await admin
      .from("workshops")
      .insert({ owner_id: id, name: shopName, phone: opt("shop_phone", 30), city: opt("shop_city", 80), email: usernameMode ? null : d.email.slice(0, 120), country: d.country, currency, specialties })
      .select("id")
      .single();
    if (wErr || !shop) {
      shopNote = wErr?.message.includes("plan_required")
        ? " A oficina não foi criada: escolha um plano que inclua a área do taller (ou crie depois, entrando na conta)."
        : " A oficina não foi criada: crie depois, entrando na conta do cliente.";
    } else if (logoRaw) {
      const m = /^data:image\/(?:png|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(logoRaw);
      const bytes = m ? Buffer.from(m[1], "base64") : null;
      const mime = bytes && bytes.length > 0 && bytes.length <= 300 * 1024
        ? bytes[0] === 0x89 && bytes[1] === 0x50 ? "image/png" : bytes[0] === 0xff && bytes[1] === 0xd8 ? "image/jpeg" : null
        : null;
      if (bytes && mime) {
        const { error: lErr } = await admin.from("workshop_logos").insert({ workshop_id: shop.id, data: `data:${mime};base64,${bytes.toString("base64")}` });
        if (lErr) shopNote = " O logo não foi salvo: envie depois em Configuración.";
      } else shopNote = " O logo não foi aceito (use PNG ou JPG): envie depois em Configuración.";
    }
    if (!shopNote) shopNote = " Oficina criada.";
  } else if (shopName.length >= 2) shopNote = " A oficina não foi criada: o tipo de conta precisa ser Oficina.";
  planNote += shopNote;

  const { accessLink, accessMessage } = await import("@/lib/access-link");
  const link = d.password ? null : await accessLink(d.email, d.locale);
  // Contato para oferecer o plano depois (só o admin vê) e pendente concluído
  if (d.phone) await supabase.from("admin_customer_contacts").upsert({ user_id: id, phone: d.phone, country: d.country });
  const draftId = String(fd.get("draft_id") ?? "");
  if (uuid.safeParse(draftId).success) await supabase.from("admin_customer_drafts").delete().eq("id", draftId);
  const { logEvent } = await import("@/lib/log");
  await logEvent("info", "admin_create_customer", "conta criada pelo administrador", { user: id, by: me.id });
  revalidatePath("/admin/usuarios");
  revalidatePath("/admin/usuarios/pendentes");
  revalidatePath("/admin");
  if (d.password) return { ok: true, userId: id, message: username ? `Conta criada.${planNote} Para entrar: usuário ${username} e a senha que você definiu.` : `Conta criada.${planNote} Já pode entrar com o e-mail e a senha que você definiu.` };
  if (!link) return { ok: true, userId: id, message: `Conta criada.${planNote} Não foi possível gerar o link agora: abra a página do cliente e gere o link de acesso.` };
  return { ok: true, userId: id, message: `Conta criada.${planNote}`, link, waText: accessMessage(d.name, d.email, link, d.locale), waPhone: d.phone, waCountry: d.country };
}

/** Novo link para o cliente criar (ou trocar) a senha. */
export async function newAccessLink(_: AdminState, fd: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const user = String(fd.get("user") ?? "");
  if (!uuid.safeParse(user).success) return fail("Usuário inválido.");
  const { data } = await supabase.rpc("admin_user_detail", { p_user: user });
  const u = data as { email?: string; full_name?: string; locale?: string } | null;
  if (!u?.email) return fail("Usuário não encontrado.");
  const locale = u.locale === "pt" ? "pt" : "es";
  const { accessLink, accessMessage } = await import("@/lib/access-link");
  const link = await accessLink(u.email, locale);
  if (!link) return fail("Não foi possível gerar o link. Confira a chave secreta do Supabase na Vercel.");
  return { ok: true, message: "Link gerado.", link, waText: accessMessage(u.full_name ?? "", u.email, link, locale) };
}

/**
 * Zera os dados de uso da conta (para limpar contas de teste), mantendo a conta, o plano e as cobranças:
 * veículos, consultas, relatórios, fotos e gravações; na oficina do responsável, clientes, ordens, agenda e fotos.
 * Os dados da oficina (nome, logo, equipe) continuam. Opcionalmente zera o contador de consultas.
 */

type AdminDb = NonNullable<ReturnType<(typeof import("@/lib/supabase/admin"))["adminClient"]>>;
/** Apaga os dados de uso de uma conta (veículos, consultas, arquivos e, na oficina dela, clientes, ordens e agenda). */
async function wipeUserData(admin: AdminDb, user: string, usage: boolean) {
  const step = async (label: string, run: () => PromiseLike<{ error: { message: string } | null }>) => {
    const { error } = await run();
    if (error) throw new Error(`${label}: ${error.message}`);
  };
    // 1) Oficina do responsável: fotos das ordens, ordens (itens e pagamentos vão junto), agenda, veículos e clientes
  const { data: shops } = await admin.from("workshops").select("id").eq("owner_id", user);
  const ids = (shops ?? []).map((w: { id: string }) => w.id);
  if (ids.length) {
    for (let i = 0; i < 50; i++) {
      const { data: photos } = await admin.from("service_order_photos").select("id, storage_path").in("workshop_id", ids).limit(200);
      if (!photos?.length) break;
      await admin.storage.from("order-photos").remove(photos.map((p: { storage_path: string }) => p.storage_path));
      await step("fotos", () => admin.from("service_order_photos").delete().in("id", photos.map((p: { id: string }) => p.id)));
    }
    await step("ordens", () => admin.from("service_orders").delete().in("workshop_id", ids));
    await step("agenda", () => admin.from("appointments").delete().in("workshop_id", ids));
    await step("veículos da oficina", () => admin.from("shop_vehicles").delete().in("workshop_id", ids));
    await step("clientes", () => admin.from("clients").delete().in("workshop_id", ids));
  }
  // 2) Fotos e gravações do assistente (arquivo e registro)
  const { removeAttachments } = await import("@/lib/media/server");
  for (let i = 0; i < 50; i++) {
    const { data: files } = await admin.from("attachments").select("id, storage_path, uploaded").eq("user_id", user).limit(200);
    if (!files?.length) break;
    await removeAttachments(admin, files);
    await step("arquivos", () => admin.from("attachments").delete().in("id", files.map((f: { id: string }) => f.id)));
  }
  // 3) Consultas (mensagens e relatórios vão junto) e veículos
  await step("consultas", () => admin.from("conversations").delete().eq("user_id", user));
  await step("mensagens", () => admin.from("messages").delete().eq("user_id", user));
  await step("relatórios", () => admin.from("reports").delete().eq("user_id", user));
  await step("veículos", () => admin.from("vehicles").delete().eq("user_id", user));
  // 4) Contador de consultas (opcional)
  if (usage) {
    await step("contador", () => admin.from("usage_events").delete().eq("user_id", user));
    await step("contador da equipe", () => admin.from("usage_events").delete().eq("billed_to", user));
  }
}

export async function resetUserData(_: AdminState, fd: FormData): Promise<AdminState> {
  const { user: me } = await requireAdmin();
  const user = String(fd.get("user") ?? "");
  if (!uuid.safeParse(user).success) return fail("Usuário inválido.");
  if (String(fd.get("confirm") ?? "").trim().toUpperCase() !== "ZERAR") return fail("Para confirmar, escreva ZERAR.");
  const usage = fd.get("usage") === "on";
  const { adminClient } = await import("@/lib/supabase/admin");
  const admin = adminClient();
  if (!admin) return fail("Configuração do servidor incompleta (chave secreta do Supabase).");
  try {
    await wipeUserData(admin, user, usage);
  } catch (e) {
    const { logEvent } = await import("@/lib/log");
    await logEvent("error", "admin_reset_user", (e as Error).message, { user, by: me.id });
    return fail("A limpeza parou no meio. Tente de novo: o que já foi apagado não volta, e o restante será apagado.");
  }
  const { logEvent } = await import("@/lib/log");
  await logEvent("info", "admin_reset_user", "dados da conta zerados pelo administrador", { user, by: me.id, usage });
  return { ...done([`/admin/usuarios/${user}`, "/admin/usuarios", "/admin"]), message: "Pronto: os dados foram zerados. A conta, o plano e a oficina continuam." };
}

/* ---------------- Cadastros pendentes (Novo cliente salvo para terminar depois) ---------------- */

const DRAFT_FIELDS = ["login_mode", "username", "name", "email", "phone", "country", "locale", "type", "plan", "interval", "periods", "shop_name", "shop_phone", "shop_city"] as const;

/** Guarda o formulário de Novo cliente como pendente (nunca a senha). Pode ser retomado de qualquer aparelho. */
export async function saveCustomerDraft(_: AdminState, fd: FormData): Promise<AdminState & { draftId?: string }> {
  const { supabase } = await requireAdmin();
  const data: Record<string, unknown> = {};
  for (const k of DRAFT_FIELDS) {
    const v = String(fd.get(k) ?? "").trim().slice(0, 200);
    if (v) data[k] = v;
  }
  const { parseSpecialties } = await import("@/lib/specialties");
  data.specialties = parseSpecialties(fd.getAll("specialties"));
  const logo = String(fd.get("logo_data") ?? "");
  if (/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(logo) && logo.length < 420_000) data.logo = logo;
  if (!data.name && !data.email && !data.shop_name && !data.username) return fail("Preencha pelo menos o nome, o e-mail ou o nome da oficina.");
  const label = String(data.shop_name ?? data.name ?? data.email ?? data.username).slice(0, 160);
  const id = String(fd.get("draft_id") ?? "");
  if (uuid.safeParse(id).success) {
    const { error } = await supabase.from("admin_customer_drafts").update({ data, label, updated_at: new Date().toISOString() }).eq("id", id);
    if (error) return fail("Não foi possível salvar o pendente.");
    revalidatePath("/admin/usuarios/pendentes");
    return { ok: true, message: "Pendente atualizado.", draftId: id };
  }
  const { data: row, error } = await supabase.from("admin_customer_drafts").insert({ data, label }).select("id").single();
  if (error || !row) return fail(error?.message.includes("admin_customer_drafts") || error?.code === "42P01" ? "Falta rodar a migração 23 no Supabase." : "Não foi possível salvar o pendente.");
  revalidatePath("/admin/usuarios/pendentes");
  revalidatePath("/admin");
  return { ok: true, message: "Salvo como pendente.", draftId: row.id };
}

export async function deleteCustomerDraft(_: AdminState, fd: FormData): Promise<AdminState> {
  const { supabase } = await requireAdmin();
  const id = String(fd.get("id") ?? "");
  if (!uuid.safeParse(id).success) return fail("Pendente inválido.");
  const { error } = await supabase.from("admin_customer_drafts").delete().eq("id", id);
  if (error) return fail("Não foi possível excluir.");
  return done(["/admin/usuarios/pendentes", "/admin"]);
}

/** Excluir um pendente (botão com confirmação na lista). */
export async function removeCustomerDraft(id: string) {
  const fd = new FormData();
  fd.set("id", id);
  return deleteCustomerDraft({}, fd);
}

/** Define uma nova senha para o cliente (ex.: conta sem e-mail que esqueceu a senha). */
export async function setCustomerPassword(_: AdminState, fd: FormData): Promise<AdminState> {
  const { user: me } = await requireAdmin();
  const user = String(fd.get("user") ?? "");
  const password = String(fd.get("password") ?? "");
  if (!uuid.safeParse(user).success) return fail("Usuário inválido.");
  if (password.length < 8 || password.length > 72) return fail("A senha precisa ter de 8 a 72 caracteres.");
  const { adminClient } = await import("@/lib/supabase/admin");
  const admin = adminClient();
  if (!admin) return fail("Configuração do servidor incompleta (chave secreta do Supabase).");
  const { error } = await admin.auth.admin.updateUserById(user, { password });
  if (error) return fail("Não foi possível trocar a senha.");
  const { logEvent } = await import("@/lib/log");
  await logEvent("info", "admin_set_password", "senha definida pelo administrador", { user, by: me.id });
  return { ok: true, message: "Senha trocada. Passe a nova senha ao cliente." };
}

/* ---------------- Conta de demonstração (painel pronto para mostrar nas oficinas) ---------------- */

/** A conta de demonstração é marcada com user_metadata.demo = true. */
export async function findDemoUser(): Promise<{ id: string; email: string; locale?: string } | null> {
  await requireAdmin();
  const { adminClient } = await import("@/lib/supabase/admin");
  const admin = adminClient();
  if (!admin) return null;
  for (let page = 1; page <= 10; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error || !data?.users?.length) break;
    const u = data.users.find((x) => (x.user_metadata as { demo?: boolean } | null)?.demo === true);
    if (u) return { id: u.id, email: u.email ?? "", locale: (u.user_metadata as { locale?: string }).locale };
    if (data.users.length < 1000) break;
  }
  return null;
}

/** Cria a conta de demonstração com usuário e senha, plano completo por 1 ano (cortesia) e dados de exemplo. */
export async function createDemoAccount(_: AdminState, fd: FormData): Promise<AdminState> {
  const { supabase, user: me } = await requireAdmin();
  const { usernameEmail, usernameSchema } = await import("@/lib/login-id");
  const u = usernameSchema.safeParse(fd.get("username"));
  const password = String(fd.get("password") ?? "");
  const locale = fd.get("locale") === "pt" ? "pt" : "es";
  const shop = String(fd.get("shop_name") ?? "").trim().slice(0, 120) || "Taller San Miguel";
  if (!u.success) return fail("Usuário inválido: de 3 a 30 letras, números, ponto ou hífen, sem espaços (ex.: demo.torq).");
  if (password.length < 8 || password.length > 72) return fail("A senha precisa ter de 8 a 72 caracteres.");
  if (await findDemoUser()) return fail("A conta de demonstração já existe. Use Restaurar dados.");
  const { adminClient } = await import("@/lib/supabase/admin");
  const admin = adminClient();
  if (!admin) return fail("Configuração do servidor incompleta (chave secreta do Supabase).");
  const specialties = ["motos", "carros", "caminhoes", "maquinas"];
  const { data: created, error } = await admin.auth.admin.createUser({
    email: usernameEmail(u.data),
    password,
    email_confirm: true,
    user_metadata: { full_name: "Carlos Benítez", account_type: "workshop", segment: "heavy", locale, specialties, demo: true },
  });
  if (error || !created.user) {
    const m = (error?.message ?? "").toLowerCase();
    return fail(m.includes("already") || m.includes("exists") || m.includes("registered") ? "Esse usuário já existe. Escolha outro." : "Não foi possível criar a conta de demonstração.");
  }
  const id = created.user.id;
  const { error: pErr } = await supabase.rpc("admin_grant_plan", { p_user: id, p_plan: "business_total", p_interval: "year", p_periods: 1, p_note: "Conta de demonstração" });
  if (pErr) return fail("Conta criada, mas o plano não foi aplicado. Aplique o BUSINESS TOTAL na página da conta e toque em Restaurar dados.");
  try {
    const { seedDemo } = await import("@/lib/demo-seed");
    await seedDemo(admin, id, shop);
  } catch (e) {
    const { logEvent } = await import("@/lib/log");
    await logEvent("error", "admin_demo", (e as Error).message, { user: id, by: me.id });
    return fail("A conta foi criada, mas os dados de exemplo não terminaram. Toque em Restaurar dados.");
  }
  const { logEvent } = await import("@/lib/log");
  await logEvent("info", "admin_demo", "conta de demonstração criada", { user: id, by: me.id });
  revalidatePath("/admin/demonstracao");
  return { ok: true, userId: id, message: `Pronto. Entre com o usuário ${u.data} e a senha que você definiu.` };
}

/** Apaga o que foi feito na demonstração e coloca os dados de exemplo de novo (conta, senha, plano e oficina continuam). */
export async function restoreDemoData(_: AdminState, fd: FormData): Promise<AdminState> {
  const { user: me } = await requireAdmin();
  void fd;
  const demo = await findDemoUser();
  if (!demo) return fail("Não há conta de demonstração.");
  const { adminClient } = await import("@/lib/supabase/admin");
  const admin = adminClient();
  if (!admin) return fail("Configuração do servidor incompleta (chave secreta do Supabase).");
  try {
    await wipeUserData(admin, demo.id, true);
    const { seedDemo } = await import("@/lib/demo-seed");
    await seedDemo(admin, demo.id, "Taller San Miguel");
  } catch (e) {
    const { logEvent } = await import("@/lib/log");
    await logEvent("error", "admin_demo", (e as Error).message, { user: demo.id, by: me.id });
    return fail("A restauração parou no meio. Tente de novo.");
  }
  revalidatePath("/admin/demonstracao");
  return { ok: true, message: "Dados de demonstração restaurados." };
}
