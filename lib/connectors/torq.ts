import "server-only";
import { adminClient } from "@/lib/supabase/admin";
import type { FoundClient } from "./types";

/*
 * Conector do TORQ AI (mesmo banco do Comercial). Traz as contas com plano pago
 * (sem administradores, equipe comercial e a conta de demonstração), com o nome da oficina quando houver.
 */
export async function listTorqClients(): Promise<FoundClient[]> {
  const db = adminClient();
  if (!db) throw new Error("Falta a chave do servidor do Supabase (SUPABASE_SECRET_KEY)");
  const [{ data: profs, error }, { data: plans }, { data: admins }, { data: staff }, { data: shops }, { data: subs }] = await Promise.all([
    db.from("profiles").select("id, full_name, plan_id, created_at, suspended").neq("plan_id", "free").limit(5000),
    db.from("plans").select("id, name"),
    db.from("admins").select("user_id"),
    db.from("sales_staff").select("user_id"),
    db.from("workshops").select("owner_id, name, phone, city").limit(5000),
    db.from("subscriptions").select("user_id, current_period_end, status").in("status", ["active", "past_due"]).limit(5000),
  ]);
  if (error) throw new Error("Não foi possível ler as contas do TORQ");
  const skip = new Set([...(admins ?? []).map((a: { user_id: string }) => a.user_id), ...(staff ?? []).map((s: { user_id: string }) => s.user_id)]);
  // Conta de demonstração (criada pelo admin) não é cliente
  const emails = new Map<string, string>();
  for (let page = 1; page <= 20; page++) {
    const { data } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    const users = data?.users ?? [];
    for (const u of users) emails.set(u.id, u.email ?? "");
    if (users.length < 1000) break;
  }
  const planName = new Map((plans ?? []).map((p: { id: string; name: string }) => [p.id, p.name]));
  const shop = new Map((shops ?? []).map((w: { owner_id: string; name: string; phone: string | null; city: string | null }) => [w.owner_id, w]));
  const due = new Map((subs ?? []).map((s: { user_id: string; current_period_end: string | null }) => [s.user_id, s.current_period_end]));
  const out: FoundClient[] = [];
  for (const p of (profs ?? []) as { id: string; full_name: string; plan_id: string; created_at: string; suspended?: boolean }[]) {
    if (skip.has(p.id) || /^demo\./i.test(emails.get(p.id) ?? "")) continue;
    const w = shop.get(p.id);
    const name = (w?.name || p.full_name || emails.get(p.id) || "").trim();
    if (name.length < 2) continue;
    const end = due.get(p.id);
    out.push({
      connector: "torq", externalId: p.id, name: name.slice(0, 160),
      plan: String(planName.get(p.plan_id) ?? p.plan_id).slice(0, 120), amount: null,
      registeredAt: p.created_at, nextDue: end ? new Date(new Date(end).getTime() - 3 * 3600e3).toISOString().slice(0, 10) : null,
      contactName: w && p.full_name ? p.full_name.slice(0, 120) : null, phone: w?.phone ?? null, city: w?.city ?? null,
      suspended: !!p.suspended,
    });
  }
  return out;
}

/* Etapa 3: suspende ou reativa a conta no TORQ. Só reativa se quem suspendeu foi o Comercial. */
const REASON = "Comercial: falta de pagamento";
export async function setTorqBlocked(userId: string, blocked: boolean) {
  const db = adminClient();
  if (!db) throw new Error("Falta a chave do servidor do Supabase (SUPABASE_SECRET_KEY)");
  const { data: p, error } = await db.from("profiles").select("suspended, suspended_reason").eq("id", userId).maybeSingle();
  if (error || !p) throw new Error("Conta não encontrada no TORQ");
  if (!blocked && p.suspended && !String(p.suspended_reason ?? "").startsWith("Comercial:")) throw new Error("A conta foi suspensa pelo admin do TORQ por outro motivo; libere por lá");
  if (blocked && p.suspended) return;
  const { error: e2 } = await db.from("profiles").update({ suspended: blocked, suspended_reason: blocked ? REASON : null }).eq("id", userId);
  if (e2) throw new Error("Não foi possível mudar a conta no TORQ");
}

export interface NewTorqAccount {
  business: string; owner: string; login: string; password?: string; phone?: string; city?: string;
  plan: string; until: string; locale: "es" | "pt"; specialties: string[]; segment: "light" | "heavy";
  legalId?: string; address?: string; email?: string;
}

/**
 * Criar acesso ao TORQ pelo Painel: conta de oficina já confirmada, plano pago até o primeiro vencimento
 * e a oficina com nome/telefone/cidade. `grant` aplica o plano com a sessão do administrador (a função do banco confere).
 */
export async function createTorqAccount(a: NewTorqAccount, grant: (userId: string) => Promise<string | null>) {
  const db = adminClient();
  if (!db) throw new Error("Configuração do servidor incompleta (chave secreta do Supabase).");
  const { data: created, error } = await db.auth.admin.createUser({
    email: a.login,
    email_confirm: true,
    ...(a.password ? { password: a.password } : {}),
    user_metadata: { full_name: a.owner, account_type: "workshop", segment: a.segment, locale: a.locale, specialties: a.specialties },
  });
  if (error || !created.user) {
    const m = `${error?.message ?? ""} ${(error as { code?: string } | null)?.code ?? ""}`.toLowerCase();
    if (m.includes("already") || m.includes("exists") || m.includes("registered")) throw new Error("Já existe uma conta no TORQ com esse e-mail ou usuário.");
    throw new Error("Não foi possível criar a conta no TORQ.");
  }
  const id = created.user.id;
  const notes: string[] = [];
  const sub = await grant(id);
  if (!sub) notes.push("O plano não foi aplicado: aplique em Admin › Usuários.");
  else {
    // Acesso pago até o primeiro vencimento (fim do dia em Assunção); depois o Painel cobra e bloqueia
    const end = new Date(`${a.until}T23:59:00-03:00`).toISOString();
    await db.from("subscriptions").update({ current_period_end: end }).eq("id", sub);
    await db.from("payments").update({ period_end: end }).eq("subscription_id", sub);
  }
  const { error: wErr } = await db.from("workshops").insert({ owner_id: id, name: a.business, phone: a.phone || null, city: a.city || null, legal_id: a.legalId || null, address: a.address || null, email: a.email || null, country: "PY", currency: "PYG", specialties: a.specialties });
  if (wErr) notes.push("A oficina não foi criada: o cliente cria ao entrar.");
  return { userId: id, notes };
}
