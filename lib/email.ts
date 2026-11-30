import "server-only";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { supabaseUrl } from "@/lib/env";
import { formatPyg, formatUsd } from "@/lib/config/plans";
import { isUsernameEmail } from "@/lib/login-id";

/**
 * E-mails transacionais ao cliente (Resend). Só funciona com RESEND_API_KEY configurada no servidor;
 * sem ela, nada é enviado e nada é marcado como enviado. Nunca derruba a operação: tempo máximo de 6 s.
 */
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
export const emailEnabled = () => Boolean(process.env.RESEND_API_KEY);

export async function sendEmail(to: string, subject: string, html: string): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  // Contas sem e-mail (usuário criado pelo admin): endereço interno, nunca recebe mensagens
  if (!key || !to || isUsernameEmail(to)) return false;
  const from = process.env.NOTIFY_FROM || "TORQ AI <no-reply@torqaiassist.com>";
  try {
    const res = await fetch(process.env.RESEND_API_URL || "https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [to], subject, html }),
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) console.error("[TORQ AI] e-mail:", res.status, (await res.text()).slice(0, 200));
    return res.ok;
  } catch (e) {
    console.error("[TORQ AI] e-mail:", e instanceof Error ? e.message : e);
    return false;
  }
}

function adminClient() {
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key || !supabaseUrl) return null;
  return createAdminClient(supabaseUrl, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

type Ctx = { email: string; name: string; locale: "pt" | "es"; planName: string; rate: number | null };

async function contextFor(admin: NonNullable<ReturnType<typeof adminClient>>, userId: string, planId: string | null): Promise<Ctx | null> {
  const [{ data: u }, { data: profile }, { data: plan }, { data: settings }] = await Promise.all([
    admin.auth.admin.getUserById(userId),
    admin.from("profiles").select("full_name, locale").eq("id", userId).maybeSingle(),
    planId ? admin.from("plans").select("name").eq("id", planId).maybeSingle() : Promise.resolve({ data: null }),
    admin.from("billing_settings").select("pyg_per_usd").eq("id", 1).maybeSingle(),
  ]);
  const email = u?.user?.email;
  if (!email) return null;
  const p = profile as { full_name?: string | null; locale?: string | null } | null;
  return {
    email,
    name: (p?.full_name || "").split(" ")[0] || "",
    locale: p?.locale === "es" ? "es" : "pt",
    planName: (plan as { name?: string } | null)?.name ?? "TORQ AI",
    rate: Number((settings as { pyg_per_usd?: number | null } | null)?.pyg_per_usd) || null,
  };
}

function layout(title: string, body: string, cta: string, site: string) {
  return `<div style="font-family:Arial,sans-serif;color:#17191D;max-width:560px"><h2 style="margin:0 0 12px">${esc(title)}</h2>${body}${
    site ? `<p style="margin-top:18px"><a href="${esc(site)}/conta/assinatura" style="background:#8A12D6;color:#fff;padding:11px 18px;border-radius:8px;text-decoration:none;display:inline-block">${esc(cta)}</a></p>` : ""
  }<p style="color:#6B717C;font-size:12px;margin-top:22px">TORQ AI · torqaiassist.com</p></div>`;
}

const money = (amount: number, currency: string, c: Ctx) =>
  currency === "USD" ? `US$ ${formatUsd(amount, c.locale)}${c.rate ? ` (≈ ${formatPyg(amount, c.rate)})` : ""}` : `${currency} ${formatUsd(amount, c.locale)}`;
const day = (iso: string, c: Ctx) => new Intl.DateTimeFormat(c.locale === "es" ? "es-PY" : "pt-BR", { dateStyle: "long", timeZone: "America/Asuncion" }).format(new Date(iso));

/** Lembretes de renovação: cobranças de renovação pendentes que ainda não receberam e-mail. */
export async function sendRenewalReminders(limit = 100): Promise<number> {
  if (!emailEnabled()) return 0;
  const admin = adminClient();
  if (!admin) return 0;
  const site = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_SITE_URL || "";
  const { data, error } = await admin
    .from("payments")
    .select("id, user_id, amount, currency, due_at, subscriptions(plan_id)")
    .eq("kind", "renewal")
    .eq("status", "pending")
    .is("reminder_sent_at", null)
    .limit(limit);
  if (error || !data) return 0;
  let sent = 0;
  for (const p of data as unknown as { id: string; user_id: string; amount: number; currency: string; due_at: string | null; subscriptions: { plan_id: string } | null }[]) {
    const c = await contextFor(admin, p.user_id, p.subscriptions?.plan_id ?? null);
    if (!c) continue;
    const pt = c.locale === "pt";
    const due = p.due_at ? day(p.due_at, c) : "";
    const title = pt ? `Sua renovação do ${c.planName} vence em ${due}` : `Su renovación de ${c.planName} vence el ${due}`;
    const body = pt
      ? `<p>Olá${c.name ? `, ${esc(c.name)}` : ""}.</p><p>A renovação do seu plano <b>${esc(c.planName)}</b> vence em <b>${esc(due)}</b>. Valor: <b>${esc(money(Number(p.amount), p.currency, c))}</b>.</p><p>Para continuar usando o TORQ AI sem interrupção, veja como pagar em Conta &gt; Assinatura. Não há cobrança automática.</p>`
      : `<p>Hola${c.name ? `, ${esc(c.name)}` : ""}.</p><p>La renovación de su plan <b>${esc(c.planName)}</b> vence el <b>${esc(due)}</b>. Monto: <b>${esc(money(Number(p.amount), p.currency, c))}</b>.</p><p>Para seguir usando TORQ AI sin interrupciones, vea cómo pagar en Cuenta &gt; Suscripción. No hay cobro automático.</p>`;
    if (await sendEmail(c.email, title, layout(title, body, pt ? "Ver como pagar" : "Ver cómo pagar", site))) {
      await admin.from("payments").update({ reminder_sent_at: new Date().toISOString() }).eq("id", p.id);
      sent++;
    }
  }
  return sent;
}

/** Confirmação de pagamento (depois que o administrador confirma). Envia uma única vez por cobrança. */
export async function sendPaymentConfirmation(paymentId: string): Promise<boolean> {
  if (!emailEnabled()) return false;
  const admin = adminClient();
  if (!admin) return false;
  const site = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_SITE_URL || "";
  const { data } = await admin
    .from("payments")
    .select("id, user_id, amount, currency, status, kind, extra_diagnoses, period_end, confirmation_sent_at, subscriptions(plan_id)")
    .eq("id", paymentId)
    .maybeSingle();
  const p = data as unknown as { id: string; user_id: string; amount: number; currency: string; status: string; kind?: string; extra_diagnoses?: number | null; period_end: string | null; confirmation_sent_at: string | null; subscriptions: { plan_id: string } | null } | null;
  if (!p || p.status !== "paid" || p.confirmation_sent_at || Number(p.amount) <= 0) return false;
  const isExtra = p.kind === "extra";
  let planId = p.subscriptions?.plan_id ?? null;
  if (isExtra) {
    const { data: prof } = await admin.from("profiles").select("plan_id").eq("id", p.user_id).maybeSingle();
    planId = (prof as { plan_id: string | null } | null)?.plan_id ?? null;
  }
  const c = await contextFor(admin, p.user_id, planId);
  if (!c) return false;
  const pt = c.locale === "pt";
  const until = p.period_end ? day(p.period_end, c) : "";
  if (isExtra) {
    const n = Number(p.extra_diagnoses) || 0;
    const t2 = pt ? `Diagnósticos extras liberados: +${n}` : `Diagnósticos extras habilitados: +${n}`;
    const b2 = pt
      ? `<p>Olá${c.name ? `, ${esc(c.name)}` : ""}.</p><p>Recebemos o seu pagamento de <b>${esc(money(Number(p.amount), p.currency, c))}</b>. Os <b>${n} diagnósticos extras</b> já estão liberados${until ? ` e valem até <b>${esc(until)}</b>` : ""}.</p><p>Obrigado por usar o TORQ AI.</p>`
      : `<p>Hola${c.name ? `, ${esc(c.name)}` : ""}.</p><p>Recibimos su pago de <b>${esc(money(Number(p.amount), p.currency, c))}</b>. Los <b>${n} diagnósticos extras</b> ya están habilitados${until ? ` y valen hasta el <b>${esc(until)}</b>` : ""}.</p><p>Gracias por usar TORQ AI.</p>`;
    const ok2 = await sendEmail(c.email, t2, layout(t2, b2, pt ? "Ver minha assinatura" : "Ver mi suscripción", site));
    if (ok2) await admin.from("payments").update({ confirmation_sent_at: new Date().toISOString() }).eq("id", p.id);
    return ok2;
  }
  const title = pt ? `Pagamento confirmado: ${c.planName}` : `Pago confirmado: ${c.planName}`;
  const body = pt
    ? `<p>Olá${c.name ? `, ${esc(c.name)}` : ""}.</p><p>Recebemos o seu pagamento de <b>${esc(money(Number(p.amount), p.currency, c))}</b>. O plano <b>${esc(c.planName)}</b> está ativo${until ? ` até <b>${esc(until)}</b>` : ""}.</p><p>Obrigado por usar o TORQ AI.</p>`
    : `<p>Hola${c.name ? `, ${esc(c.name)}` : ""}.</p><p>Recibimos su pago de <b>${esc(money(Number(p.amount), p.currency, c))}</b>. El plan <b>${esc(c.planName)}</b> está activo${until ? ` hasta el <b>${esc(until)}</b>` : ""}.</p><p>Gracias por usar TORQ AI.</p>`;
  const ok = await sendEmail(c.email, title, layout(title, body, pt ? "Ver minha assinatura" : "Ver mi suscripción", site));
  if (ok) await admin.from("payments").update({ confirmation_sent_at: new Date().toISOString() }).eq("id", p.id);
  return ok;
}
