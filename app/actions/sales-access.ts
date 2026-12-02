"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { AdminState } from "@/app/actions/admin";
import { requireSales } from "@/lib/sales-auth";
import { todayAsuncion } from "@/lib/sales";

type AccessState = AdminState & { link?: string; waText?: string; waPhone?: string; login?: string; centralUrl?: string };
const fail = (message: string): AccessState => ({ error: message });

/** Painel Araújo Tech › Criar acesso: cria o cliente no sistema escolhido e já deixa a cobrança pronta. */
export async function createAccess(_: AccessState, fd: FormData): Promise<AccessState> {
  const { supabase, isAdmin, name: who } = await requireSales();
  if (!isAdmin) return fail("Só o administrador cria acessos.");
  const system = String(fd.get("system") ?? "");
  if (system in CENTRAL_SYS) return centralAccess(supabase, who, system as keyof typeof CENTRAL_SYS, fd);
  if (system !== "torq") return fail("Escolha o sistema.");

  const { usernameEmail, usernameSchema } = await import("@/lib/login-id");
  const rawLogin = String(fd.get("login") ?? "").trim();
  const isEmail = rawLogin.includes("@");
  const email = isEmail ? z.string().trim().toLowerCase().email().max(200).safeParse(rawLogin) : null;
  const user = !isEmail ? usernameSchema.safeParse(rawLogin) : null;
  if (isEmail ? !email?.success : !user?.success) return fail(isEmail ? "E-mail inválido." : "Usuário inválido: de 3 a 30 letras, números, ponto ou hífen, sem espaços (ex.: tallercarlos).");
  const login = email?.success ? email.data : usernameEmail(user!.success ? user!.data : "x");
  const password = String(fd.get("password") ?? "");
  if (password && (password.length < 8 || password.length > 72)) return fail("A senha precisa ter pelo menos 8 caracteres.");
  if (!isEmail && !password) return fail("Sem e-mail, defina uma senha (mínimo 8 caracteres).");

  const p = z.object({
    business: z.string().trim().min(2).max(120),
    owner: z.string().trim().max(120).optional(),
    phone: z.string().trim().max(30).optional(),
    city: z.string().trim().max(80).optional(),
    plan: z.string().regex(/^[a-z0-9_]{2,40}$/),
    amount: z.coerce.number().int().min(0).max(1e9),
    first_due: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    locale: z.enum(["es", "pt"]).catch("es"),
    specialty: z.enum(["motos", "carros", "caminhoes", "maquinas"]).catch("carros"),
  }).safeParse({
    business: fd.get("business"), owner: fd.get("owner") || undefined, phone: fd.get("phone") || undefined, city: fd.get("city") || undefined,
    plan: fd.get("plan"), amount: fd.get("amount") || 0, first_due: fd.get("first_due"), locale: fd.get("locale"), specialty: fd.get("specialty"),
  });
  if (!p.success) {
    const f = p.error.issues[0]?.path[0];
    return fail(f === "business" ? "Informe o nome da oficina." : f === "plan" ? "Escolha o plano." : f === "first_due" ? "Informe o primeiro vencimento." : "Dados inválidos.");
  }
  const d = p.data;
  const today = todayAsuncion();
  if (d.first_due < today) return fail("O primeiro vencimento não pode ser antes de hoje.");
  const { segmentFor } = await import("@/lib/specialties");

  const { createTorqAccount } = await import("@/lib/connectors/torq");
  let res: { userId: string; notes: string[] };
  try {
    res = await createTorqAccount(
      { business: d.business, owner: d.owner || d.business, login, password: password || undefined, phone: d.phone, city: d.city, plan: d.plan, until: d.first_due, locale: d.locale, specialties: [d.specialty], segment: segmentFor([d.specialty]) },
      async (uid) => {
        const { data, error } = await supabase.rpc("admin_grant_plan", { p_user: uid, p_plan: d.plan, p_interval: "month", p_periods: 1, p_note: "Criado pelo Painel Araújo Tech" });
        return error || !data ? null : String(data);
      },
    );
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Não foi possível criar a conta.");
  }

  // Cliente no Painel, já ligado ao TORQ, com valor e vencimento
  let { data: prod } = await supabase.from("sales_products").select("id").eq("connector", "torq").maybeSingle();
  if (!prod) {
    const { data: byName } = await supabase.from("sales_products").select("id").is("connector", null).ilike("name", "torq%").limit(1).maybeSingle();
    if (byName && !(await supabase.from("sales_products").update({ connector: "torq" }).eq("id", byName.id)).error) prod = byName;
    else prod = (await supabase.from("sales_products").insert({ name: "TORQ AI", connector: "torq", active: false, sort: 90 }).select("id").single()).data;
  }
  const { data: plan } = await supabase.from("plans").select("name").eq("id", d.plan).maybeSingle();
  const { error: cErr } = await supabase.from("sales_clients").insert({
    business_name: d.business, contact_name: d.owner || null, contact_phone: d.phone || null, city: d.city || null,
    product_id: prod?.id ?? null, plan: plan?.name ?? d.plan, amount: d.amount, start_date: today, due_day: Number(d.first_due.slice(8, 10)),
    first_due: d.first_due, source: "torq", external_id: res.userId, registered_at: new Date().toISOString(), needs_review: false, status: "active",
    notes: `Acesso criado no Painel por ${who}`,
  });
  if (cErr) res.notes.push("A conta foi criada, mas não entrou na lista do Painel: clique em Buscar agora.");
  revalidatePath("/comercial/clientes");

  const extra = res.notes.length ? ` ${res.notes.join(" ")}` : "";
  const shown = isEmail ? login : login.split("@")[0];
  if (password) return { ok: true, login: shown, message: `Acesso ao TORQ criado.${extra} Para entrar: ${shown} e a senha que você definiu.` };
  const { accessLink, accessMessage } = await import("@/lib/access-link");
  const link = await accessLink(login, d.locale);
  if (!link) return { ok: true, login: shown, message: `Acesso ao TORQ criado.${extra} Gere o link de acesso em Admin › Usuários.` };
  return { ok: true, login: shown, message: `Acesso ao TORQ criado.${extra}`, link, waText: accessMessage(d.owner || d.business, login, link, d.locale), waPhone: d.phone };
}

/** Sistemas da Central Araújo Tech: conector do painel → sistema na Central. */
const CENTRAL_SYS = { vitrix: "catalogo", guia: "guia", agenda: "agenda", caixa: "caja", pulpito: "pulpito", igreja: "iglesia" } as const;
const CENTRAL_ADMIN = "https://araujotechsistemas.com/admin/";

type Sb = Awaited<ReturnType<typeof requireSales>>["supabase"];
async function productFor(supabase: Sb, connector: string, label: string) {
  const { data: byConn } = await supabase.from("sales_products").select("id").eq("connector", connector).maybeSingle();
  if (byConn) return byConn.id as string;
  const { data: np } = await supabase.from("sales_products").insert({ name: label, connector, active: false, sort: 90 }).select("id").single();
  return (np?.id as string | undefined) ?? null;
}

/**
 * Vitrix, Guía, Agenda, Caixa, Púlpito e Igrejas: o cliente entra já no painel (valor e vencimento) e a Central
 * abre com o cadastro preenchido. Quando ele é registrado lá, o painel liga os dois sozinho (mesmo nome e sistema).
 */
async function centralAccess(supabase: Sb, who: string, system: keyof typeof CENTRAL_SYS, fd: FormData): Promise<AccessState> {
  const p = z.object({
    business: z.string().trim().min(2).max(120),
    owner: z.string().trim().max(120).optional(),
    phone: z.string().trim().max(30).optional(),
    city: z.string().trim().max(80).optional(),
    amount: z.coerce.number().int().min(0).max(1e9),
    first_due: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  }).safeParse({ business: fd.get("business"), owner: fd.get("owner") || undefined, phone: fd.get("phone") || undefined, city: fd.get("city") || undefined, amount: fd.get("amount") || 0, first_due: fd.get("first_due") });
  if (!p.success) {
    const f = p.error.issues[0]?.path[0];
    return fail(f === "business" ? "Informe o nome do cliente." : f === "first_due" ? "Informe o primeiro vencimento." : "Dados inválidos.");
  }
  const d = p.data;
  const today = todayAsuncion();
  if (d.first_due < today) return fail("O primeiro vencimento não pode ser antes de hoje.");
  const { CONNECTOR_LABEL } = await import("@/lib/connectors/types");
  const productId = await productFor(supabase, system, CONNECTOR_LABEL[system]);
  const { error } = await supabase.from("sales_clients").insert({
    business_name: d.business, contact_name: d.owner || null, contact_phone: d.phone || null, city: d.city || null, product_id: productId,
    amount: d.amount, start_date: today, due_day: Number(d.first_due.slice(8, 10)), first_due: d.first_due, needs_review: false, status: "active",
    notes: `Acesso pedido no Painel por ${who}: concluir na Central`,
  });
  if (error) return fail("Não foi possível salvar o cliente no painel.");
  revalidatePath("/comercial/clientes");
  const trial = Math.max(0, Math.round((Date.parse(`${d.first_due}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86400000));
  const q = new URLSearchParams({ novo: "1", sys: CENTRAL_SYS[system], name: d.business, ...(d.phone ? { wa: d.phone } : {}), ...(d.city ? { city: d.city } : {}), ...(d.owner ? { contact: d.owner } : {}), ...(d.amount ? { lp: String(d.amount) } : {}), ...(trial ? { trial: String(trial) } : {}) });
  return { ok: true, message: `${d.business} entrou no painel. Falta só tocar em Registrar na Central, que já abre com tudo preenchido.`, centralUrl: `${CENTRAL_ADMIN}?${q.toString()}` };
}
