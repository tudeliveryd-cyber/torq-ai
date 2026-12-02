"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { z } from "zod";
import { cookies } from "next/headers";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { RECOVERY_COOKIE, isValidRecoveryToken } from "@/lib/password-recovery";
import { isSupabaseConfigured, siteUrl, appUrl, supabaseUrl, supabasePublicKey } from "@/lib/env";
import { getLocale } from "@/lib/i18n/server";
import { verifyTurnstile } from "@/lib/turnstile";
import { parseSpecialties, segmentFor } from "@/lib/specialties";
import { emailSchema, mapAuthError, passwordSchema, safeNext, type AuthErrorKey } from "@/lib/validations/auth";
import { isUsernameEmail, loginFromInput } from "@/lib/login-id";

export interface AuthState {
  error?: AuthErrorKey;
  ok?: boolean;
  email?: string;
}

async function origin() {
  // Endereço configurado tem prioridade (evita depender do cabeçalho Host)
  if (process.env.NEXT_PUBLIC_APP_URL) return appUrl();
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  return host ? `${proto}://${host}` : siteUrl();
}

export async function signIn(_: AuthState, formData: FormData): Promise<AuthState> {
  if (!isSupabaseConfigured) return { error: "generic" };
  // Aceita e-mail ou usuário (contas sem e-mail criadas pelo administrador)
  const typed = String(formData.get("email") ?? "").trim();
  const login = loginFromInput(typed);
  const password = z.string().min(1).safeParse(formData.get("password"));
  if (!login) return { error: "invalidEmail", email: typed };
  if (!password.success) return { error: "invalidCredentials", email: typed };

  const supabase = await createClient();
  const { data: signed, error } = await supabase.auth.signInWithPassword({ email: login, password: password.data });
  if (error) return { error: mapAuthError(error), email: typed };

  // Equipe comercial (ex.: o sócio) entra direto no Comercial
  const next = safeNext(formData.get("next"));
  if (signed.user?.user_metadata?.sales_only === true && !next.startsWith("/comercial")) redirect("/comercial/funil");
  redirect(next);
}

const signUpSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: emailSchema,
  password: passwordSchema,
  accountType: z.enum(["mechanic", "workshop"]).catch("mechanic"),
  segment: z.enum(["light", "heavy"]).catch("light"),
});

export async function signUp(_: AuthState, formData: FormData): Promise<AuthState> {
  if (!isSupabaseConfigured) return { error: "generic" };
  if (!(await verifyTurnstile(formData))) return { error: "captcha" };
  const parsed = signUpSchema.safeParse({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    password: formData.get("password"),
    accountType: formData.get("accountType"),
    segment: formData.get("segment"),
  });
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    if (field === "fullName") return { error: "nameRequired" };
    if (field === "email") return { error: "invalidEmail" };
    if (field === "password") return { error: "weakPassword" };
    return { error: "generic" };
  }

  const { fullName, email, password, accountType } = parsed.data;
  // Especialidades (E1): o segmento compatível sai delas; formulários antigos ainda podem mandar só o segmento.
  const specialties = parseSpecialties(formData.getAll("specialties"));
  if ((formData.has("specialties") || formData.get("specialtiesForm") === "1") && !specialties.length) return { error: "specialtiesRequired", email };
  const segment = specialties.length ? segmentFor(specialties) : parsed.data.segment;
  const locale = await getLocale();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${await origin()}/auth/callback?next=${encodeURIComponent(safeNext(formData.get("next")))}`,
      data: { full_name: fullName, account_type: accountType, segment, locale, ...(specialties.length ? { specialties } : {}) },
    },
  });

  if (error) return { error: mapAuthError(error), email };
  // Quando o e-mail já existe e a confirmação está ativa, o Supabase retorna um usuário sem identidades.
  if (data.user && data.user.identities?.length === 0) return { error: "userExists", email };
  const { notifyNewSignup } = await import("@/lib/notify");
  await notifyNewSignup({ name: fullName, email, accountType, specialties, locale });
  if (data.session) redirect(safeNext(formData.get("next")));
  return { ok: true, email };
}

export async function requestPasswordReset(_: AuthState, formData: FormData): Promise<AuthState> {
  if (!isSupabaseConfigured) return { error: "generic" };
  // Conta com usuário (sem e-mail): não há para onde mandar o link
  const typed = String(formData.get("email") ?? "").trim();
  if (typed && (!typed.includes("@") || isUsernameEmail(typed))) return { error: "usernameNoReset", email: typed };
  const email = emailSchema.safeParse(formData.get("email"));
  if (!email.success) return { error: "invalidEmail" };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email.data, {
    redirectTo: `${await origin()}/auth/callback?next=/redefinir-senha`,
  });
  // Não revela se o e-mail existe; só informa limite de envios.
  if (error && mapAuthError(error) === "rateLimit") return { error: "rateLimit" };
  return { ok: true, email: email.data };
}

export async function updatePassword(_: AuthState, formData: FormData): Promise<AuthState> {
  const password = passwordSchema.safeParse(formData.get("password"));
  if (!password.success) return { error: "weakPassword" };
  if (formData.get("password") !== formData.get("confirm")) return { error: "passwordMismatch" };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) return { error: "generic" };

  // Veio pelo link de recuperação (B4): pode definir a senha sem a atual.
  // Logado normalmente: precisa confirmar a senha atual.
  const jar = await cookies();
  const recovery = isValidRecoveryToken(jar.get(RECOVERY_COOKIE)?.value, user.id);
  if (!recovery) {
    const current = String(formData.get("current") ?? "");
    if (!current) return { error: "wrongCurrentPassword" };
    // Confere a senha atual sem mexer na sessão do navegador
    const check = createPlainClient(supabaseUrl, supabasePublicKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error: wrong } = await check.auth.signInWithPassword({ email: user.email, password: current });
    if (wrong) return { error: mapAuthError(wrong) === "rateLimit" ? "rateLimit" : "wrongCurrentPassword" };
    await check.auth.signOut({ scope: "local" }).catch(() => {});
  }

  const { error } = await supabase.auth.updateUser({ password: password.data });
  if (error) return { error: mapAuthError(error) };
  if (recovery) jar.delete(RECOVERY_COOKIE);
  return { ok: true };
}

export async function signOut() {
  if (isSupabaseConfigured) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect("/");
}

/** Sair do Painel Comercial / Minha agenda: volta para o site oficial da Araújo Tech (não para o TORQ). */
export async function signOutAraujo() {
  if (isSupabaseConfigured) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect("https://araujotechsistemas.com");
}
