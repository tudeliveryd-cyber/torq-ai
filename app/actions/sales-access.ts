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
    specialties: z.array(z.enum(["motos", "carros", "caminhoes", "maquinas"])).min(1).catch(["carros"]),
    legal_id: z.string().trim().max(30).optional(),
    address: z.string().trim().max(200).optional(),
  }).safeParse({
    business: fd.get("business"), owner: fd.get("owner") || undefined, phone: fd.get("phone") || undefined, city: fd.get("city") || undefined,
    plan: fd.get("plan"), amount: fd.get("amount") || 0, first_due: fd.get("first_due"), locale: fd.get("locale"), specialties: [...new Set(fd.getAll("specialty").map(String))],
    legal_id: fd.get("legal_id") || undefined, address: fd.get("address") || undefined,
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
      { business: d.business, owner: d.owner || d.business, login, password: password || undefined, phone: d.phone, city: d.city, plan: d.plan, until: d.first_due, locale: d.locale, specialties: d.specialties, segment: segmentFor(d.specialties), legalId: d.legal_id, address: d.address, email: isEmail ? login : undefined },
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
  const paidNow = closingPaid(fd);
  const { data: newC, error: cErr } = await supabase.from("sales_clients").insert({
    business_name: d.business, contact_name: d.owner || null, contact_phone: d.phone || null, city: d.city || null,
    product_id: prod?.id ?? null, plan: plan?.name ?? d.plan, amount: d.amount, start_date: today, due_day: Number(d.first_due.slice(8, 10)),
    first_due: d.first_due, ...(closingExtra(fd) ? { first_extra: closingExtra(fd) } : {}), ...trialOf(fd, d.first_due), ...repOf(fd), source: "torq", external_id: res.userId, registered_at: new Date().toISOString(), needs_review: false, status: "active",
    notes: `Acesso criado no Painel por ${who}`,
  }).select("id").single();
  if (newC && paidNow) await recordClosingPayment(supabase, newC.id, d.first_due, paidNow, who);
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
 * Vitrix, Guía, Agenda, Caixa, Púlpito e Igrejas: com a chave do Firebase na Vercel, o cliente é criado direto
 * na Central (cadastro, licença, ficha da Guía, catálogo e login do Vitrix) e entra no painel já ligado.
 * Sem a chave, o cliente entra no painel e a Central abre com o cadastro preenchido (só falta tocar em Registrar).
 */
async function centralAccess(supabase: Sb, who: string, system: keyof typeof CENTRAL_SYS, fd: FormData): Promise<AccessState> {
  const p = z.object({
    business: z.string().trim().min(2).max(120),
    owner: z.string().trim().max(120).optional(),
    phone: z.string().trim().max(30).optional(),
    city: z.string().trim().max(80).optional(),
    amount: z.coerce.number().int().min(0).max(1e9),
    first_due: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    ramo: z.string().regex(/^[a-z]{2,30}$/).optional(),
    plan_id: z.string().regex(/^[A-Za-z0-9_-]{1,60}$/).optional(),
    guia_cat: z.string().regex(/^[a-z][a-z0-9]{0,15}$/).optional(),
    acct: z.string().trim().toLowerCase().email().max(160).optional(),
  }).safeParse({ acct: fd.get("acct") || undefined, business: fd.get("business"), owner: fd.get("owner") || undefined, phone: fd.get("phone") || undefined, city: fd.get("city") || undefined, amount: fd.get("amount") || 0, first_due: fd.get("first_due"), ramo: fd.get("ramo") || undefined, guia_cat: fd.get("guia_cat") || undefined, plan_id: fd.get("plan_id") || undefined });
  if (!p.success) {
    const f = p.error.issues[0]?.path[0];
    return fail(f === "business" ? "Informe o nome do cliente." : f === "first_due" ? "Informe o primeiro vencimento." : f === "acct" ? "O e-mail da conta no Meu Púlpito não é válido." : "Dados inválidos.");
  }
  const d = p.data;
  if ((system === "pulpito" || system === "igreja") && !d.acct) return fail("Informe o e-mail da conta do cliente no Meu Púlpito: é por ele que o bloqueio e a liberação chegam ao app.");
  const today = todayAsuncion();
  if (d.first_due < today) return fail("O primeiro vencimento não pode ser antes de hoje.");
  const { CONNECTOR_LABEL } = await import("@/lib/connectors/types");
  const label = CONNECTOR_LABEL[system];
  const productId = await productFor(supabase, system, label);
  const row = {
    business_name: d.business, contact_name: d.owner || null, contact_phone: d.phone || null, city: d.city || null, product_id: productId,
    amount: d.amount, start_date: today, due_day: Number(d.first_due.slice(8, 10)), first_due: d.first_due, needs_review: false, status: "active",
    ...(closingExtra(fd) ? { first_extra: closingExtra(fd) } : {}), ...trialOf(fd, d.first_due), ...repOf(fd),
  };

  const paidNow = closingPaid(fd);
  const { serviceAccountState } = await import("@/lib/connectors/central");
  // Aliado Tu Delivery na Guía: grátis, sem mensalidade nem comissão; só publica a ficha (não entra na cobrança)
  if (system === "guia" && fd.get("g_pk") === "td") {
    if (serviceAccountState() !== "ok") return fail("Falta a chave do Firebase na Vercel para publicar na Guía. Cadastre o aliado pelo Registro rápido da Central.");
    const { createCentralClient } = await import("@/lib/connectors/central-create");
    try {
      const made = await createCentralClient({
        sys: "guia", name: d.business, contact: d.owner || null, phone: d.phone || null, city: d.city || null, amount: 0, firstDue: today, today, guiaCat: d.guia_cat, planId: null, guia: guiaFromForm(fd),
      });
      const bio = made.guia?.bio;
      const waText = `Hola ${d.owner || d.business}, ¡${d.business} ya está publicado en la Guía de Santa Rita como Aliado Tu Delivery!\n\nLo encontrás en ${made.guia?.page ?? "https://guiadesantarita.com/"}${bio ? `\n\nTu link para poner en la bio del Instagram:\n${bio}` : ""}\n\nCualquier cambio, escribinos. Araújo Tech Sistemas`;
      return { ok: true, message: `${d.business} publicado na Guía como Aliado Tu Delivery (grátis, sem mensalidade nem comissão). Não entra na lista de cobrança; para mudar ou tirar, use a Central.`, link: bio ?? undefined, waText, waPhone: d.phone };
    } catch (e) {
      return fail(`Não deu para publicar na Guía: ${e instanceof Error ? e.message : "erro desconhecido"}. Tente de novo.`);
    }
  }
  if (serviceAccountState() === "ok") {
    const { createCentralClient } = await import("@/lib/connectors/central-create");
    let made: Awaited<ReturnType<typeof createCentralClient>>;
    try {
      made = await createCentralClient({
        sys: CENTRAL_SYS[system], name: d.business, contact: d.owner || null, phone: d.phone || null, city: d.city || null, amount: d.amount, firstDue: d.first_due, today, paidNow, ramo: d.ramo, guiaCat: d.guia_cat,
        planId: d.plan_id ?? null, guia: system === "guia" ? guiaFromForm(fd) : null, vitrixOpts: system === "vitrix" ? vitrixFromForm(fd) : null, acct: d.acct ?? null,
      });
    } catch (e) {
      return fail(`Não deu para criar na Central: ${e instanceof Error ? e.message : "erro desconhecido"}. Nada foi cobrado; tente de novo.`);
    }
    const { data: newC, error } = await supabase.from("sales_clients").insert({
      ...row, plan: made.planName, source: system, external_id: made.externalId, link_ref: made.linkRef, registered_at: new Date().toISOString(),
      notes: `Acesso criado no Painel por ${who}`,
    }).select("id").single();
    if (newC && paidNow) await recordClosingPayment(supabase, newC.id, d.first_due, paidNow, who);
    revalidatePath("/comercial/clientes");
    const warn = error ? " Ele já está na Central, mas não entrou na lista do Painel: toque em Buscar agora." : "";
    if (made.vitrix) {
      const v = made.vitrix;
      const waText = `Hola ${d.owner || d.business}, tu catálogo Vitrix ya está listo.\n\nCatálogo: ${v.catalog}\nPanel para cargar productos: ${v.panel}\nUsuario: ${v.login}\nContraseña provisoria: ${v.password}\n\nAl entrar por primera vez el sistema te pide crear tu contraseña. Cualquier duda, escribinos. Araújo Tech Sistemas`;
      return { ok: true, message: `Catálogo Vitrix de ${d.business} criado, com os produtos de exemplo do ramo.${warn} Usuário: ${v.login} · Senha provisória: ${v.password} (anote: ela não fica salva no Painel).`, login: v.login, link: v.catalog, waText, waPhone: d.phone };
    }
    if (made.guia) {
      const bio = made.guia.bio;
      const waText = `Hola ${d.owner || d.business}, ¡${d.business} ya está publicado en la Guía de Santa Rita! ${made.planName ? `Plan ${made.planName}. ` : ""}\n\nLo encontrás en ${made.guia.page}${bio ? `\n\nTu link para poner en la bio del Instagram:\n${bio}` : ""}\n\nCualquier cambio, escribinos. Araújo Tech Sistemas`;
      return { ok: true, message: `${d.business} publicado na Guía (${made.planName ?? "plano pago"}) e no Painel, ${vencTxt(fd, d.first_due)}.${warn}`, link: bio ?? undefined, waText, waPhone: d.phone };
    }
    const waText = `Hola ${d.owner || d.business}, ya está activado tu acceso a ${label} de Araújo Tech Sistemas. Cualquier duda, escribinos. ¡Gracias!`;
    return { ok: true, message: `${d.business} criado no ${label} e no Painel, ${vencTxt(fd, d.first_due)}.${system === "guia" ? " A ficha já aparece na Guía." : ""}${warn}`, waText, waPhone: d.phone };
  }

  const { data: newC, error } = await supabase.from("sales_clients").insert({ ...row, notes: `Acesso pedido no Painel por ${who}: concluir na Central` }).select("id").single();
  if (error) return fail("Não foi possível salvar o cliente no painel.");
  if (newC && paidNow) await recordClosingPayment(supabase, newC.id, d.first_due, paidNow, who);
  revalidatePath("/comercial/clientes");
  const trial = Math.max(0, Math.round((Date.parse(`${d.first_due}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86400000));
  const q = new URLSearchParams({ novo: "1", sys: CENTRAL_SYS[system], name: d.business, ...(d.phone ? { wa: d.phone } : {}), ...(d.city ? { city: d.city } : {}), ...(d.owner ? { contact: d.owner } : {}), ...(d.amount ? { lp: String(d.amount) } : {}), ...(trial ? { trial: String(trial) } : {}) });
  return { ok: true, message: `${d.business} entrou no painel. Falta só tocar em Registrar na Central, que já abre com tudo preenchido.`, centralUrl: `${CENTRAL_ADMIN}?${q.toString()}` };
}

const str = (fd: FormData, k: string, max: number) => String(fd.get(k) ?? "").slice(0, max);
function jsonOf<T>(v: string): T | null { try { return JSON.parse(v) as T; } catch { return null; } }

/** Ficha da Guía vinda do formulário (os campos g_*). A validação final é a mesma da Central (guiaEntry). */
function guiaFromForm(fd: FormData) {
  const dy = jsonOf<{ on: boolean; a: [string, string]; b: [string, string] }[]>(str(fd, "g_dy", 4000));
  const gl = jsonOf<string[]>(str(fd, "g_gl", 2000));
  return {
    d: str(fd, "g_d", 600), cat: str(fd, "g_cat", 20) || null, sub: str(fd, "g_sub", 20) || null, newCat: str(fd, "g_newcat", 40) || null,
    tel: str(fd, "g_tel", 30) || str(fd, "phone", 30), wl: str(fd, "g_wl", 30), ls: str(fd, "g_ls", 60), ig: str(fd, "g_ig", 120),
    a: str(fd, "g_a", 140), map: str(fd, "g_map", 600), mo: str(fd, "g_mo", 3), hrs: str(fd, "g_hrs", 80),
    dy: Array.isArray(dy) && dy.length === 7 ? dy : null, mu: str(fd, "g_mu", 600), mt: (fd.get("g_mt") === "cat" ? "cat" : "menu") as "cat" | "menu",
    lg: str(fd, "g_lg", 60000), lgh: str(fd, "g_lgh", 100), ph: str(fd, "g_ph", 120000), phh: str(fd, "g_phh", 100),
    gl: Array.isArray(gl) ? gl.map(String).slice(0, 6) : [], on: fd.get("g_on") !== "0",
    pk: (["pres", "rec", "port"].includes(String(fd.get("g_pk"))) ? fd.get("g_pk") : undefined) as "pres" | "rec" | "port" | undefined,
    td: fd.get("g_pk") === "td",
  };
}
function vitrixFromForm(fd: FormData) {
  return { sub: str(fd, "v_sub", 40), logo: str(fd, "v_logo", 700000), domain: str(fd, "v_domain", 120), segc: str(fd, "v_segc", 60), cats: str(fd, "v_cats", 600), ig: str(fd, "v_ig", 120) };
}

/** Sobe uma imagem grande da ficha da Guía (logo nítido, capa ou foto da galeria) antes de criar o acesso. */
export async function uploadGuiaImage(kind: "lh" | "pc" | "gl", dataUrl: string): Promise<{ ref?: string; error?: string }> {
  const { isAdmin } = await requireSales();
  if (!isAdmin) return { error: "Só o administrador cria acessos." };
  if (!["lh", "pc", "gl"].includes(kind)) return { error: "Imagem inválida." };
  try {
    const { putGuiaImage } = await import("@/lib/connectors/central-create");
    return { ref: await putGuiaImage(kind, String(dataUrl)) };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Não deu para subir a imagem." };
  }
}

/** Valor cobrado no fechamento (modo "Cobrei hoje"), ou 0. */
/** Em teste (sem cobrança) até o fim do teste: fica fora da cobrança até terminar o teste em Clientes (migração 33). */
/** Vendedor que fechou (para a comissão). */
function repOf(fd: FormData) {
  const r = String(fd.get("rep_id") ?? "");
  return /^[0-9a-f-]{36}$/i.test(r) ? { rep_id: r } : {};
}
function trialOf(fd: FormData, until: string) {
  return fd.get("bill_mode") === "trial" ? { trial_until: until, needs_review: false } : {};
}
function vencTxt(fd: FormData, due: string) {
  const br = due.split("-").reverse().join("/");
  return fd.get("bill_mode") === "trial" ? `em teste até ${br} (fora da cobrança)` : `com vencimento em ${br}`;
}
function closingExtra(fd: FormData) {
  if (fd.get("bill_mode") !== "paid") return 0;
  const v = Number(String(fd.get("first_extra") ?? "").replace(/[^\d-]/g, ""));
  return Number.isFinite(v) && Math.abs(v) <= 1e9 ? Math.round(v) : 0;
}
function closingPaid(fd: FormData) {
  if (fd.get("bill_mode") !== "paid") return 0;
  const v = Number(String(fd.get("paid_now") ?? "").replace(/\D/g, ""));
  return Number.isFinite(v) && v > 0 && v <= 1e10 ? Math.round(v) : 0;
}

/**
 * Registra o que o cliente pagou no fechamento. Fica no mês anterior ao 1º vencimento
 * (a conta do "em aberto" começa no 1º vencimento), então conta como recebido hoje e entra na comissão.
 */
async function recordClosingPayment(supabase: Sb, clientId: string, firstDue: string, amount: number, who: string) {
  const d = new Date(`${firstDue.slice(0, 7)}-01T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - 1);
  const period = d.toISOString().slice(0, 10);
  const fmt = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" }).format(new Date(`${firstDue}T12:00:00Z`));
  await supabase.from("sales_client_payments").insert({ client_id: clientId, period, amount, note: `Mensalidade cobrada no fechamento (1º vencimento ${fmt})` });
  await supabase.from("sales_client_log").insert({ client_id: clientId, actor_name: who, action: "paid", detail: `Fechamento · Gs. ${amount.toLocaleString("es-PY")} · 1º vencimento ${fmt}` });
}
