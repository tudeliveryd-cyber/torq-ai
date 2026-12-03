"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSales } from "@/lib/sales-auth";
import type { AdminState } from "@/app/actions/admin";
import { amountFor, billingStatus, chargeStage, todayAsuncion, type SalesClient } from "@/lib/sales";

/* Agenda comercial — ações do administrador (tabelas com acesso só de admin). */

const uuid = z.string().uuid();
const fail = (message: string): AdminState & { link?: string; waText?: string } => ({ error: message });
const opt = (fd: FormData, k: string, max: number) => {
  const v = String(fd.get(k) ?? "").trim().slice(0, max);
  return v || null;
};
const https = (v: string | null) => (v && /^https:\/\/\S+$/.test(v) ? v : null);
const refresh = () => {
  revalidatePath("/comercial", "layout");
};

/* ---------- Vendedores ---------- */
export async function saveRep(_: AdminState, fd: FormData): Promise<AdminState> {
  const { supabase } = await requireSales();
  const id = String(fd.get("id") ?? "");
  const name = String(fd.get("name") ?? "").trim();
  if (name.length < 2) return fail("Informe o nome do vendedor.");
  const row: Record<string, unknown> = { name: name.slice(0, 120), phone: opt(fd, "phone", 30), notes: opt(fd, "notes", 500), active: fd.get("active") !== "off", updated_at: new Date().toISOString() };
  // Migração 36: dono ou sócio (só manda o campo quando o formulário tem a opção)
  // (vendedor comum não manda o campo, para continuar funcionando antes da migração)
  if (fd.get("role") === "owner") row.is_owner = true;
  else if (fd.get("was_owner") === "1") row.is_owner = false;
  const { error } = uuid.safeParse(id).success
    ? await supabase.from("sales_reps").update(row).eq("id", id)
    : await supabase.from("sales_reps").insert(row);
  if (error) return fail(error.code === "42P01" ? "Falta rodar a migração 24 no Supabase." : error.code === "42703" || error.code === "PGRST204" ? "Falta rodar a migração 36 no Supabase para marcar o dono." : "Não foi possível salvar o vendedor.");
  refresh();
  return { ok: true, message: "Vendedor salvo." };
}

/** Gera um link novo (o anterior para de funcionar na hora). */
export async function issueRepLink(_: AdminState, fd: FormData): Promise<AdminState & { link?: string; waText?: string }> {
  const { supabase } = await requireSales();
  const id = String(fd.get("id") ?? "");
  const days = [30, 90, 180, 365].includes(Number(fd.get("days"))) ? Number(fd.get("days")) : 90;
  if (!uuid.safeParse(id).success) return fail("Vendedor inválido.");
  const { newRepToken } = await import("@/lib/sales");
  const { raw, hash } = newRepToken();
  const expires = new Date(Date.now() + days * 864e5).toISOString();
  const { data, error } = await supabase.from("sales_reps").update({ token_hash: hash, token_expires_at: expires, active: true, updated_at: new Date().toISOString() }).eq("id", id).select("*").single();
  if (error || !data) return fail("Não foi possível gerar o link.");
  const { publicOrigin } = await import("@/lib/origin");
  const link = `${await publicOrigin()}/v/${raw}`;
  const first = String(data.name).split(/\s+/)[0];
  const waText = data.is_owner
    ? `Seu link de dono do Painel Araújo Tech:\n${link}\n\nAí você registra suas visitas, reuniões, ligações, vendas e pedidos de sistema personalizado, sem precisar entrar no Painel. Abra e salve na tela de início (Compartilhar › Adicionar à Tela de Início). O link é pessoal: não compartilhe.`
    : `Hola ${first}, bienvenido al equipo comercial de Araújo Tech Sistemas.\n\nEsta es tu agenda de visitas:\n${link}\n\nAhí vas a ver tus visitas del día con dirección y mapa, las presentaciones de cada sistema para mostrar al cliente y dónde registrar cómo te fue.\n\nAbrilo y guardalo en la pantalla de inicio (Compartir › Agregar a inicio). El enlace es personal: no lo compartas.`;
  refresh();
  return { ok: true, message: `Link gerado. Vale por ${days} dias.`, link, waText };
}

export async function revokeRepLink(_: AdminState, fd: FormData): Promise<AdminState> {
  const { supabase } = await requireSales();
  const id = String(fd.get("id") ?? "");
  if (!uuid.safeParse(id).success) return fail("Vendedor inválido.");
  const { error } = await supabase.from("sales_reps").update({ token_hash: null, token_expires_at: null, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) return fail("Não foi possível cancelar o link.");
  refresh();
  return { ok: true, message: "Link cancelado. O vendedor não acessa mais a agenda." };
}

/* ---------- Sistemas para apresentar ---------- */
export async function saveProduct(_: AdminState, fd: FormData): Promise<AdminState> {
  const { supabase } = await requireSales();
  const id = String(fd.get("id") ?? "");
  const name = String(fd.get("name") ?? "").trim();
  if (name.length < 2) return fail("Informe o nome do sistema.");
  const linkRaw = opt(fd, "link", 500);
  if (linkRaw && !https(linkRaw)) return fail("O link precisa começar com https://");
  const row: Record<string, unknown> = { name: name.slice(0, 80), description: opt(fd, "description", 300), link: https(linkRaw), active: fd.get("active") !== "off", sort: Number(fd.get("sort")) || 0 };
  // Migração 27: sistema ligado a um conector (de onde vêm os clientes)
  if (fd.has("connector")) {
    const { isConnector } = await import("@/lib/connectors/types");
    const c = String(fd.get("connector") ?? "");
    row.connector = isConnector(c) ? c : null;
  }
  const save = (r: Record<string, unknown>) => (uuid.safeParse(id).success ? supabase.from("sales_products").update(r).eq("id", id) : supabase.from("sales_products").insert(r));
  let { error } = await save(row);
  if (error && (error.code === "42703" || error.code === "PGRST204") && "connector" in row) {
    const { connector: _c, ...rest } = row;
    void _c;
    ({ error } = await save(rest));
  }
  if (error?.code === "23505") return fail("Esse conector já está ligado a outro sistema.");
  if (error) return fail(error.code === "42P01" ? "Falta rodar a migração 24 no Supabase." : "Não foi possível salvar o sistema.");
  refresh();
  return { ok: true, message: "Sistema salvo." };
}

/* ---------- Visitas ---------- */
export async function saveVisit(_: AdminState, fd: FormData): Promise<AdminState & { visitId?: string }> {
  const { supabase, name: who } = await requireSales();
  const { asuncionInstant } = await import("@/lib/sales");
  const id = String(fd.get("id") ?? "");
  const rep = String(fd.get("rep_id") ?? "");
  const business = String(fd.get("business_name") ?? "").trim();
  const when = asuncionInstant(String(fd.get("date") ?? ""), String(fd.get("time") ?? ""));
  if (!uuid.safeParse(rep).success) return fail("Escolha o vendedor.");
  if (business.length < 2) return fail("Informe o nome do estabelecimento.");
  if (!when) return fail("Informe a data e a hora.");
  const mapsRaw = opt(fd, "maps_url", 500);
  if (mapsRaw && !https(mapsRaw)) return fail("O link do mapa precisa começar com https://");
  const kind = (await import("@/lib/sales")).kindOf(fd.get("kind"));
  const products = fd.getAll("product_ids").map(String).filter((x) => uuid.safeParse(x).success);
  const row = {
    rep_id: rep, kind, business_name: business.slice(0, 160), contact_name: opt(fd, "contact_name", 120), contact_phone: opt(fd, "contact_phone", 30),
    address: opt(fd, "address", 240), city: opt(fd, "city", 80), maps_url: https(mapsRaw), scheduled_at: when, product_ids: products,
    instructions: opt(fd, "instructions", 1000), updated_at: new Date().toISOString(),
  };
  if (uuid.safeParse(id).success) {
    const { data: before } = await supabase.from("sales_visits").select("*").eq("id", id).single();
    if (before?.deleted_at) return fail("Esta visita está excluída. Restaure antes de editar.");
    const { error } = await supabase.from("sales_visits").update(row).eq("id", id);
    if (error) return fail("Não foi possível salvar a visita.");
    const { fmtDateTime } = await import("@/lib/sales-labels");
    const moved = before && new Date(before.scheduled_at).getTime() !== new Date(when).getTime();
    await supabase.from("sales_visit_log").insert({
      visit_id: id, actor: "admin", actor_name: who, action: moved ? "rescheduled" : "edited",
      detail: moved ? `De ${fmtDateTime(before!.scheduled_at, "pt")} para ${fmtDateTime(when, "pt")}` : null,
    });
    refresh();
    return { ok: true, message: "Visita salva.", visitId: id };
  }
  // Toda visita pertence a um negócio (empresa no funil). Sem negócio escolhido, cria um novo como "Novo contato".
  let dealId = String(fd.get("deal_id") ?? "");
  if (!uuid.safeParse(dealId).success) {
    const { data: deal, error: e0 } = await supabase
      .from("sales_deals")
      .insert({ rep_id: rep, business_name: row.business_name, contact_name: row.contact_name, contact_phone: row.contact_phone, address: row.address, city: row.city, maps_url: row.maps_url, product_ids: products })
      .select("id")
      .single();
    if (e0 || !deal) return fail(e0?.code === "42P01" ? "Falta rodar a migração 24 no Supabase." : "Não foi possível criar o negócio.");
    dealId = deal.id;
    await supabase.from("sales_deal_log").insert({ deal_id: dealId, actor: "admin", actor_name: who, to_stage: "new", detail: "Negócio criado · Novo contato" });
  }
  const { data, error } = await supabase.from("sales_visits").insert({ ...row, deal_id: dealId }).select("id").single();
  if (error || !data) return fail(error?.code === "42P01" ? "Falta rodar a migração 24 no Supabase." : "Não foi possível criar a visita.");
  await supabase.from("sales_visit_log").insert({ visit_id: data.id, actor: "admin", actor_name: who, action: "created", detail: null });
  const { fmtDateTime } = await import("@/lib/sales-labels");
  await supabase.from("sales_deal_log").insert({ deal_id: dealId, visit_id: data.id, actor: "admin", actor_name: who, detail: `Agendada: ${fmtDateTime(when, "pt")}` });
  refresh();
  return { ok: true, message: "Visita criada.", visitId: data.id };
}

export async function cancelVisit(_: AdminState, fd: FormData): Promise<AdminState> {
  const { supabase, name: who } = await requireSales();
  const id = String(fd.get("id") ?? "");
  if (!uuid.safeParse(id).success) return fail("Visita inválida.");
  const { error } = await supabase.from("sales_visits").update({ status: "canceled", updated_at: new Date().toISOString() }).eq("id", id).eq("status", "scheduled");
  if (error) return fail("Não foi possível cancelar.");
  await supabase.from("sales_visit_log").insert({ visit_id: id, actor: "admin", actor_name: who, action: "canceled", detail: opt(fd, "reason", 300) });
  refresh();
  return { ok: true, message: "Visita cancelada." };
}

/* Atalhos para botões de confirmação (sem formulário). */
export async function revokeRepLinkById(id: string): Promise<AdminState> {
  const fd = new FormData();
  fd.set("id", id);
  return revokeRepLink({}, fd);
}
export async function cancelVisitById(id: string): Promise<AdminState> {
  const fd = new FormData();
  fd.set("id", id);
  return cancelVisit({}, fd);
}

/* ---------- Excluir, restaurar, desfazer e visita extra (migração 29) ---------- */
const MIG29 = "Falta rodar a migração 29 no Supabase.";
const noMig = (e: { code?: string; message?: string } | null) => !!e && (e.code === "42703" || e.code === "PGRST204" || e.code === "42883" || e.code === "PGRST202" || e.code === "42P01");

/**
 * Exclui a visita da agenda sem apagar: vai para "Excluídas" e pode ser restaurada ou desfeita.
 * Se já foi realizada, continua no histórico do cliente e no relatório.
 */
export async function deleteVisit(id: string, reason?: string): Promise<AdminState> {
  const { supabase, name: who } = await requireSales();
  if (!uuid.safeParse(id).success) return fail("Visita inválida.");
  const { data: v } = await supabase.from("sales_visits").select("*").eq("id", id).maybeSingle();
  if (!v) return fail("Visita não encontrada.");
  if (v.deleted_at) return { ok: true, message: "Já estava excluída." };
  const why = String(reason ?? "").trim().slice(0, 300) || null;
  const { error } = await supabase.from("sales_visits").update({ deleted_at: new Date().toISOString(), deleted_by: who.slice(0, 120), delete_reason: why }).eq("id", id);
  if (error) return fail(noMig(error) ? MIG29 : "Não foi possível excluir.");
  await supabase.from("sales_visit_log").insert({ visit_id: id, actor: "admin", actor_name: who, action: "deleted", detail: why });
  if (v.deal_id) await supabase.from("sales_deal_log").insert({ deal_id: v.deal_id, visit_id: id, actor: "admin", actor_name: who, detail: ["Visita excluída da agenda", why].filter(Boolean).join(" · ") });
  refresh();
  return { ok: true, message: v.status === "done" ? "Excluída da agenda. Como já foi realizada, continua no histórico e no relatório." : "Visita excluída. Você pode restaurar em Excluídas." };
}

export async function restoreVisit(id: string): Promise<AdminState> {
  const { supabase, name: who } = await requireSales();
  if (!uuid.safeParse(id).success) return fail("Visita inválida.");
  const { data, error } = await supabase.from("sales_visits").update({ deleted_at: null, deleted_by: null, delete_reason: null }).eq("id", id).not("deleted_at", "is", null).select("deal_id");
  if (error) return fail(noMig(error) ? MIG29 : "Não foi possível restaurar.");
  if (!data?.length) return { ok: true, message: "Esta visita já estava na agenda." };
  await supabase.from("sales_visit_log").insert({ visit_id: id, actor: "admin", actor_name: who, action: "restored", detail: null });
  if (data[0].deal_id) await supabase.from("sales_deal_log").insert({ deal_id: data[0].deal_id, visit_id: id, actor: "admin", actor_name: who, detail: "Visita restaurada na agenda" });
  refresh();
  return { ok: true, message: "Visita restaurada na agenda." };
}

/** Desfaz a última alteração da visita (volta os campos que mudaram). Cada desfazer também fica no histórico. */
export async function undoVisitChange(id: string): Promise<AdminState> {
  const { supabase, name: who } = await requireSales();
  if (!uuid.safeParse(id).success) return fail("Visita inválida.");
  const { data, error } = await supabase.rpc("sales_visit_undo", { p_visit: id });
  if (error) return fail(noMig(error) ? MIG29 : "Não foi possível desfazer.");
  if (!data) return fail("Não há alteração para desfazer.");
  const r = data as { changed?: string[]; at?: string };
  const { changedText, fmtDateTime } = await import("@/lib/sales-labels");
  const changed = Array.isArray(r.changed) ? r.changed : [];
  const { data: now } = await supabase.from("sales_visits").select("*").eq("id", id).maybeSingle();
  const where = changed.includes("deleted_at") ? (now?.deleted_at ? " · voltou para Excluídas" : " · voltou para a agenda") : "";
  const detail = `Desfeita a alteração de ${r.at ? fmtDateTime(r.at, "pt") : "—"}: ${changedText(changed)}${where}`;
  await supabase.from("sales_visit_log").insert({ visit_id: id, actor: "admin", actor_name: who, action: "undone", detail: detail.slice(0, 2000) });
  if (now?.deal_id) await supabase.from("sales_deal_log").insert({ deal_id: now.deal_id, visit_id: id, actor: "admin", actor_name: who, detail: detail.slice(0, 2000) });
  refresh();
  return { ok: true, message: "Alteração desfeita." };
}

/** Escritório registra uma visita extra (atendimento feito sem agendamento). */
export async function saveExtraVisit(_: AdminState, fd: FormData): Promise<AdminState & { visitId?: string }> {
  const { supabase, name: who } = await requireSales();
  const { insertExtraVisit } = await import("@/lib/sales-extra");
  const r = await insertExtraVisit(supabase, fd, String(fd.get("rep_id") ?? ""), { kind: "admin", name: who, lang: "pt" });
  if ("error" in r) return fail(r.error);
  refresh();
  return { ok: true, message: "Visita extra registrada.", visitId: r.id };
}

/* ---------- Clientes fechados e vencimentos ---------- */
export async function saveClient(_: AdminState, fd: FormData): Promise<AdminState & { clientId?: string }> {
  const { supabase, name: who, isAdmin } = await requireSales();
  const id = String(fd.get("id") ?? "");
  const business = String(fd.get("business_name") ?? "").trim();
  if (business.length < 2) return fail("Informe o nome do cliente.");
  const dueDay = Number(fd.get("due_day"));
  if (!(dueDay >= 1 && dueDay <= 31)) return fail("Dia de vencimento entre 1 e 31.");
  const start = String(fd.get("start_date") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return fail("Informe a data de início.");
  const product = String(fd.get("product_id") ?? "");
  const rep = String(fd.get("rep_id") ?? "");
  const deal = String(fd.get("deal_id") ?? "");
  const status = ["active", "paused", "canceled"].includes(String(fd.get("status"))) ? String(fd.get("status")) : "active";
  const row = {
    business_name: business.slice(0, 160), contact_name: opt(fd, "contact_name", 120), contact_phone: opt(fd, "contact_phone", 30), city: opt(fd, "city", 80),
    product_id: uuid.safeParse(product).success ? product : null, plan: opt(fd, "plan", 120),
    amount: Math.max(0, Math.round(Number(String(fd.get("amount") ?? "").replace(/\D/g, "")) || 0)),
    start_date: start, due_day: dueDay, status, rep_id: uuid.safeParse(rep).success ? rep : null, notes: opt(fd, "notes", 1000), updated_at: new Date().toISOString(),
  };
  // Migração 26: tolerância e id no sistema (só quando o formulário manda; sem a migração, salva como antes)
  const extra: Record<string, unknown> = {};
  if (fd.has("grace_days")) {
    const g = Number(fd.get("grace_days"));
    if (!(Number.isInteger(g) && g >= 0 && g <= 30)) return fail("Tolerância entre 0 e 30 dias.");
    extra.grace_days = g;
  }
  if (fd.has("external_id")) extra.external_id = opt(fd, "external_id", 160);
  // Migração 27: primeiro vencimento (dias grátis) e, ao salvar, o cliente deixa de estar "falta confirmar"
  if (fd.has("first_due")) {
    const fdue = String(fd.get("first_due") ?? "");
    if (fdue && !/^\d{4}-\d{2}-\d{2}$/.test(fdue)) return fail("Primeiro vencimento inválido.");
    if (fdue && fdue < start) return fail("O primeiro vencimento não pode ser antes do início.");
    extra.first_due = fdue || null;
    extra.needs_review = false;
  }
  // Migração 32: valor a mais (ou a menos) no 1º vencimento
  if (fd.has("first_extra")) {
    const fx = Number(String(fd.get("first_extra") ?? "").replace(/[^\d-]/g, "") || 0);
    if (!Number.isFinite(fx) || Math.abs(fx) > 1e9) return fail("Valor a mais no 1º vencimento inválido.");
    extra.first_extra = Math.round(fx);
  }
  // Migração 39: instalação própria (só o dono marca). Sem mensalidade, cobrança, comissão nem vendedor.
  let own: boolean | null = null;
  if (fd.has("own_install")) {
    if (!isAdmin) return fail("Só o dono marca instalação própria.");
    own = fd.get("own_install") === "1";
    if (own) { row.amount = 0; row.rep_id = null; extra.trial_until = null; extra.first_extra = 0; extra.needs_review = false; }
  }
  if (own !== null) {
    const ownRow = { ...row, ...extra, own_install: own };
    const r = id
      ? (uuid.safeParse(id).success ? await supabase.from("sales_clients").update(ownRow).eq("id", id).select("id").single() : { data: null, error: { code: "uuid" } })
      : await supabase.from("sales_clients").insert({ ...ownRow, deal_id: uuid.safeParse(deal).success ? deal : null }).select("id").single();
    const noCol = r.error?.code === "42703" || r.error?.code === "PGRST204";
    // sem a migração 39, "Não" salva como antes; "Sim" avisa que falta a migração
    if (!(noCol && !own)) {
      if (r.error || !r.data) return fail(noCol ? "Falta rodar a migração 39 no Supabase." : r.error?.code === "uuid" ? "Cliente inválido." : "Não foi possível salvar.");
      refresh();
      return { ok: true, message: id ? "Cliente salvo." : "Cliente cadastrado.", clientId: r.data.id };
    }
  }
  if (id) {
    if (!uuid.safeParse(id).success) return fail("Cliente inválido.");
    let { error } = await supabase.from("sales_clients").update({ ...row, ...extra }).eq("id", id);
    if (error && (error.code === "42703" || error.code === "PGRST204") && Object.keys(extra).length) ({ error } = await supabase.from("sales_clients").update(row).eq("id", id));
    if (error) return fail(error.code === "42P01" ? "Falta rodar a migração 24." : "Não foi possível salvar.");
    refresh();
    return { ok: true, message: "Cliente salvo.", clientId: id };
  }
  const dealId = uuid.safeParse(deal).success ? deal : null;
  let { data, error } = await supabase.from("sales_clients").insert({ ...row, ...extra, deal_id: dealId }).select("id").single();
  if (error && (error.code === "42703" || error.code === "PGRST204") && Object.keys(extra).length) ({ data, error } = await supabase.from("sales_clients").insert({ ...row, deal_id: dealId }).select("id").single());
  if (error || !data) return fail(error?.code === "42P01" ? "Falta rodar a migração 24." : "Não foi possível cadastrar.");
  void who;
  refresh();
  return { ok: true, message: "Cliente cadastrado.", clientId: data.id };
}

const periodOk = (p: string) => /^\d{4}-\d{2}-01$/.test(p);
const monthPt = (period: string) => new Intl.DateTimeFormat("pt-BR", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${period}T12:00:00Z`)).replace(".", "");
type Db = Awaited<ReturnType<typeof requireSales>>["supabase"];
/** Histórico de cobrança (migração 26). Se a tabela ainda não existe, segue sem registrar. */
async function clientLog(db: Db, clientId: string, who: string | null, action: "blocked" | "unblocked" | "paid" | "unpaid" | "system_blocked" | "system_unblocked" | "system_error", detail: string | null) {
  await db.from("sales_client_log").insert({ client_id: clientId, actor_name: who ? who.slice(0, 120) : null, action, detail: detail ? detail.slice(0, 500) : null });
}


/** Etapa 3: leva o bloqueio/liberação para o sistema do cliente e guarda o resultado (migração 28). */
async function applyInSystem(db: Db, c: SalesClient, blocked: boolean, who: string | null): Promise<string | null> {
  const { setBlockedInSystem } = await import("@/lib/connectors/block");
  const r = await setBlockedInSystem(c, blocked);
  if (!r) return null;
  const at = new Date().toISOString();
  if (r.ok) {
    await db.from("sales_clients").update({ sync_state: "ok", sync_error: null, sync_at: at, ...(r.linkRef ? { link_ref: r.linkRef } : {}) }).eq("id", c.id);
    await clientLog(db, c.id, who, blocked ? "system_blocked" : "system_unblocked", blocked ? `Bloqueado no ${r.label}` : `Liberado no ${r.label}`);
    return null;
  }
  await db.from("sales_clients").update({ sync_state: "error", sync_error: r.error.slice(0, 300), sync_at: at }).eq("id", c.id);
  await clientLog(db, c.id, who, "system_error", r.error);
  return r.error;
}

export async function markClientPaid(clientId: string, period: string): Promise<AdminState> {
  const { supabase, name: who } = await requireSales();
  if (!uuid.safeParse(clientId).success || !periodOk(period)) return fail("Dados inválidos.");
  const { data: c } = await supabase.from("sales_clients").select("*").eq("id", clientId).maybeSingle();
  if (!c) return fail("Cliente não encontrado.");
  if ((c as SalesClient).trial_until) return fail("Este cliente está em teste: use Terminar teste.");
  if ((c as SalesClient).own_install) return fail("Instalação própria: não tem mensalidade.");
  const due = amountFor(c as SalesClient, period);
  const { error } = await supabase.from("sales_client_payments").insert({ client_id: clientId, period, amount: due });
  if (error && error.code !== "23505") return fail("Não foi possível marcar.");
  await clientLog(supabase, clientId, who, "paid", `${monthPt(period)} · Gs. ${due.toLocaleString("es-PY")}`);
  // Estava bloqueado e, com este pagamento, saiu do "para bloquear": desbloqueia na hora.
  let message = "Marcado como pago.";
  if ((c as SalesClient).blocked_at) {
    const { data: pays } = await supabase.from("sales_client_payments").select("period").eq("client_id", clientId).limit(2000);
    const st = billingStatus(c as SalesClient, new Set((pays ?? []).map((p: { period: string }) => p.period)), todayAsuncion());
    if (chargeStage({ ...(c as SalesClient), blocked_at: null }, st.days).stage !== "to_block") {
      const { error: e2 } = await supabase.from("sales_clients").update({ blocked_at: null, blocked_by: null, block_reason: null, updated_at: new Date().toISOString() }).eq("id", clientId);
      if (!e2) {
        await clientLog(supabase, clientId, who, "unblocked", "Desbloqueado pelo pagamento");
        const err = await applyInSystem(supabase, c as SalesClient, false, who);
        message = err ? `Pago e desbloqueado aqui, mas não no sistema (${err}).` : "Pago e desbloqueado.";
      }
    }
  }
  refresh();
  return { ok: true, message };
}
export async function unmarkClientPaid(clientId: string, period: string): Promise<AdminState> {
  const { supabase, name: who } = await requireSales();
  if (!uuid.safeParse(clientId).success || !periodOk(period)) return fail("Dados inválidos.");
  const { error } = await supabase.from("sales_client_payments").delete().eq("client_id", clientId).eq("period", period);
  if (error) return fail("Não foi possível desfazer.");
  await clientLog(supabase, clientId, who, "unpaid", monthPt(period));
  refresh();
  return { ok: true, message: "Pagamento desfeito." };
}

/** Bloqueio por falta de pagamento (Etapa 1: fica registrado no Comercial; o bloqueio no sistema vem na Etapa 3). */
export async function blockClient(clientId: string): Promise<AdminState> {
  const { supabase, name: who } = await requireSales();
  if (!uuid.safeParse(clientId).success) return fail("Dados inválidos.");
  const { data: c } = await supabase.from("sales_clients").select("*").eq("id", clientId).maybeSingle();
  if (!c) return fail("Cliente não encontrado.");
  if ((c as SalesClient).blocked_at) return { ok: true, message: "Já estava bloqueado." };
  const { data: pays } = await supabase.from("sales_client_payments").select("period").eq("client_id", clientId).limit(2000);
  const st = billingStatus(c as SalesClient, new Set((pays ?? []).map((p: { period: string }) => p.period)), todayAsuncion());
  const reason = st.days < 0 ? `Atrasado ${-st.days} dia(s) · vencimento de ${monthPt(st.period)}` : "Bloqueado manualmente";
  const { error } = await supabase.from("sales_clients").update({ blocked_at: new Date().toISOString(), blocked_by: who ? who.slice(0, 120) : null, block_reason: reason.slice(0, 300), updated_at: new Date().toISOString() }).eq("id", clientId);
  if (error) return fail(error.code === "42703" || error.code === "PGRST204" ? "Falta rodar a migração 26 no Supabase." : "Não foi possível bloquear.");
  await clientLog(supabase, clientId, who, "blocked", reason);
  const err = await applyInSystem(supabase, c as SalesClient, true, who);
  refresh();
  if (err) return fail(`Bloqueado aqui, mas não no sistema: ${err}`);
  return { ok: true, message: (c as SalesClient).source ? "Cliente bloqueado no sistema." : "Cliente marcado como bloqueado." };
}
/** Bloquear agora (só o dono): bloqueia antes do vencimento, a pedido ou para teste. Também vale para cliente em teste. */
export async function blockClientNow(clientId: string): Promise<AdminState> {
  const { isAdmin } = await requireSales();
  if (!isAdmin) return fail("Só o dono pode bloquear antes do vencimento.");
  return blockClient(clientId);
}
export async function unblockClient(clientId: string): Promise<AdminState> {
  const { supabase, name: who } = await requireSales();
  if (!uuid.safeParse(clientId).success) return fail("Dados inválidos.");
  const { data: c } = await supabase.from("sales_clients").select("*").eq("id", clientId).maybeSingle();
  if (!c) return fail("Cliente não encontrado.");
  const { error } = await supabase.from("sales_clients").update({ blocked_at: null, blocked_by: null, block_reason: null, updated_at: new Date().toISOString() }).eq("id", clientId);
  if (error) return fail(error.code === "42703" || error.code === "PGRST204" ? "Falta rodar a migração 26 no Supabase." : "Não foi possível desbloquear.");
  await clientLog(supabase, clientId, who, "unblocked", "Desbloqueado manualmente");
  const err = await applyInSystem(supabase, c as SalesClient, false, who);
  refresh();
  if (err) return fail(`Desbloqueado aqui, mas não no sistema: ${err}`);
  return { ok: true, message: "Cliente desbloqueado." };
}

/** Tenta de novo levar o bloqueio/liberação atual para o sistema do cliente. */
export async function retryClientSystem(clientId: string): Promise<AdminState> {
  const { supabase, name: who } = await requireSales();
  if (!uuid.safeParse(clientId).success) return fail("Dados inválidos.");
  const { data: c } = await supabase.from("sales_clients").select("*").eq("id", clientId).maybeSingle();
  if (!c) return fail("Cliente não encontrado.");
  const err = await applyInSystem(supabase, c as SalesClient, !!(c as SalesClient).blocked_at, who);
  refresh();
  return err ? fail(err) : { ok: true, message: "Pronto: o sistema do cliente foi atualizado." };
}

/* ---------- Clientes de todos os sistemas (conectores) ---------- */
export async function syncClientsNow(): Promise<AdminState> {
  const { supabase } = await requireSales();
  const { syncAll } = await import("@/lib/connectors");
  const r = await syncAll(supabase, { force: true });
  refresh();
  if (r.errors.length && !r.found) return fail(r.errors.join(" · "));
  const parts = [`${r.found} cliente(s) nos sistemas`, `${r.added} novo(s) no Comercial`];
  if (r.linked) parts.push(`${r.linked} ligado(s) a quem já estava aqui`);
  return { ok: true, message: parts.join(" · ") + (r.errors.length ? ` · Aviso: ${r.errors.join(" · ")}` : "") };
}

/** Confirma um cliente que veio de um sistema: valor, dia de vencimento e primeiro vencimento. */
export async function confirmClient(_: AdminState, fd: FormData): Promise<AdminState> {
  const { supabase } = await requireSales();
  const id = String(fd.get("id") ?? "");
  if (!uuid.safeParse(id).success) return fail("Cliente inválido.");
  const amount = Math.max(0, Math.round(Number(String(fd.get("amount") ?? "").replace(/\D/g, "")) || 0));
  if (!amount) return fail("Informe o valor mensal.");
  const dueDay = Number(fd.get("due_day"));
  if (!(dueDay >= 1 && dueDay <= 31)) return fail("Dia de vencimento entre 1 e 31.");
  const fdue = String(fd.get("first_due") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fdue)) return fail("Informe o primeiro vencimento.");
  const { data: c } = await supabase.from("sales_clients").select("start_date").eq("id", id).maybeSingle();
  if (!c) return fail("Cliente não encontrado.");
  const row: Record<string, unknown> = { amount, due_day: dueDay, first_due: fdue, needs_review: false, updated_at: new Date().toISOString() };
  if (fdue < String(c.start_date)) row.start_date = fdue;
  const { error } = await supabase.from("sales_clients").update(row).eq("id", id);
  if (error) return fail(error.code === "42703" || error.code === "PGRST204" ? "Falta rodar a migração 27 no Supabase." : "Não foi possível confirmar.");
  refresh();
  return { ok: true, message: "Cliente confirmado." };
}

/* ---------- Equipe comercial (só o administrador) ---------- */
export async function createStaff(_: AdminState, fd: FormData): Promise<AdminState> {
  const { requireAdmin } = await import("@/lib/admin");
  const { supabase } = await requireAdmin();
  const { usernameEmail, usernameSchema } = await import("@/lib/login-id");
  const name = String(fd.get("name") ?? "").trim();
  const u = usernameSchema.safeParse(String(fd.get("username") ?? "").trim().toLowerCase());
  const password = String(fd.get("password") ?? "");
  if (name.length < 2) return fail("Informe o nome.");
  if (!u.success) return fail("Usuário: só letras minúsculas, números, ponto ou traço (ex.: socio.comercial).");
  if (password.length < 8) return fail("A senha precisa de pelo menos 8 caracteres.");
  const { adminClient } = await import("@/lib/supabase/admin");
  const admin = adminClient();
  if (!admin) return fail("Configuração do servidor incompleta (chave secreta do Supabase).");
  const { data: created, error } = await admin.auth.admin.createUser({
    email: usernameEmail(u.data), password, email_confirm: true,
    user_metadata: { full_name: name.slice(0, 120), sales_only: true, locale: "pt-BR" },
  });
  if (error || !created.user) {
    const m = (error?.message ?? "").toLowerCase();
    return fail(m.includes("already") || m.includes("exists") || m.includes("registered") ? "Esse usuário já existe. Escolha outro." : "Não foi possível criar o acesso.");
  }
  const { error: e2 } = await supabase.from("sales_staff").insert({ user_id: created.user.id, name: name.slice(0, 120) });
  if (e2) {
    await admin.auth.admin.deleteUser(created.user.id);
    return fail(e2.code === "42P01" ? "Falta rodar a migração 24." : "Não foi possível criar o acesso.");
  }
  refresh();
  return { ok: true, message: `Acesso criado. Usuário: ${u.data}` };
}

export async function removeStaff(userId: string): Promise<AdminState> {
  const { requireAdmin } = await import("@/lib/admin");
  await requireAdmin();
  if (!uuid.safeParse(userId).success) return fail("Inválido.");
  const { adminClient } = await import("@/lib/supabase/admin");
  const admin = adminClient();
  if (!admin) return fail("Configuração do servidor incompleta.");
  // Só remove contas criadas como "só Comercial" (nunca um cliente do TORQ ou um administrador)
  const { data: u } = await admin.auth.admin.getUserById(userId);
  if (!u.user || u.user.user_metadata?.sales_only !== true) return fail("Esta conta não é da equipe comercial.");
  await admin.from("sales_staff").delete().eq("user_id", userId);
  await admin.auth.admin.deleteUser(userId);
  refresh();
  return { ok: true, message: "Acesso removido." };
}

/* ---------- Negócios (funil) ---------- */
export async function changeDealStage(_: AdminState, fd: FormData): Promise<AdminState> {
  const { supabase, name } = await requireSales();
  const id = String(fd.get("deal_id") ?? "");
  if (!uuid.safeParse(id).success) return fail("Negócio inválido.");
  const { data: deal } = await supabase.from("sales_deals").select("*").eq("id", id).maybeSingle();
  if (!deal) return fail("Negócio não encontrado.");
  const { parseStageInput, applyStage, createFollowUp, parseInstall } = await import("@/lib/sales-deal");
  const { asuncionInstant } = await import("@/lib/sales");
  const input = parseStageInput(fd);
  if (!input) return fail("Escolha a etapa.");
  const followAt = fd.get("follow") === "on" ? asuncionInstant(String(fd.get("follow_date") ?? ""), String(fd.get("follow_time") ?? "")) : null;
  if (fd.get("follow") === "on" && !followAt) return fail("Escolha a data e a hora do retorno.");
  if (followAt && new Date(followAt).getTime() < Date.now() - 60e3) return fail("O retorno precisa ser numa data futura.");
  const { data: openFollow } = await supabase.from("sales_visits").select("*").eq("deal_id", id).eq("status", "scheduled").limit(50);
  input.hasFollowUp = !!followAt || (openFollow ?? []).some((v: { deleted_at?: string | null }) => !v.deleted_at);
  const install = input.stage === "won" ? parseInstall(fd, "pt") : null;
  if (install && "error" in install) return fail(install.error);
  const actor = { kind: "admin" as const, name, lang: "pt" as const };
  const err = await applyStage(supabase, deal, input, actor);
  if (err) return fail(err);
  if (followAt) {
    const rep = (deal.rep_id as string | null) ?? String(fd.get("rep_id") ?? "");
    if (!uuid.safeParse(rep).success) return fail("Etapa salva, mas o negócio não tem vendedor para o retorno.");
    const kind = (await import("@/lib/sales")).kindOf(fd.get("follow_kind"));
    const { data: lastV } = await supabase.from("sales_visits").select("*").eq("deal_id", id).neq("status", "scheduled").order("scheduled_at", { ascending: false }).limit(1).maybeSingle();
    const ok = await createFollowUp(supabase, deal, lastV ?? null, { when: followAt, kind, reason: opt(fd, "follow_reason", 1000), repId: rep }, actor);
    if (!ok) return fail("Etapa salva, mas não foi possível agendar o retorno.");
  }
  if (install && !("error" in install)) {
    const rep = (deal.rep_id as string | null) ?? "";
    if (!uuid.safeParse(rep).success) return fail("Venda salva, mas o negócio não tem vendedor para a instalação.");
    const { data: lastV2 } = await supabase.from("sales_visits").select("*").eq("deal_id", id).neq("status", "scheduled").order("scheduled_at", { ascending: false }).limit(1).maybeSingle();
    const ok = await createFollowUp(supabase, { ...deal, stage: "won" }, lastV2 ?? null, { when: install.when, kind: "install", reason: install.notes ?? "Instalação", repId: rep }, actor);
    if (!ok) return fail("Venda salva, mas não foi possível agendar a instalação.");
  }
  refresh();
  return { ok: true, message: "Etapa atualizada." };
}

export async function saveDeal(_: AdminState, fd: FormData): Promise<AdminState> {
  const { supabase, name } = await requireSales();
  const id = String(fd.get("id") ?? "");
  if (!uuid.safeParse(id).success) return fail("Negócio inválido.");
  const business = String(fd.get("business_name") ?? "").trim();
  if (business.length < 2) return fail("Informe o nome da empresa.");
  const rep = String(fd.get("rep_id") ?? "");
  const mapsRaw = opt(fd, "maps_url", 500);
  if (mapsRaw && !https(mapsRaw)) return fail("O link do mapa precisa começar com https://");
  const { data: before } = await supabase.from("sales_deals").select("rep_id").eq("id", id).maybeSingle();
  const row = {
    business_name: business.slice(0, 160), contact_name: opt(fd, "contact_name", 120), contact_phone: opt(fd, "contact_phone", 30),
    address: opt(fd, "address", 240), city: opt(fd, "city", 80), maps_url: https(mapsRaw), notes: opt(fd, "notes", 2000),
    rep_id: uuid.safeParse(rep).success ? rep : null, updated_at: new Date().toISOString(),
  };
  const { error } = await supabase.from("sales_deals").update(row).eq("id", id);
  if (error) return fail("Não foi possível salvar.");
  if (before && before.rep_id !== row.rep_id) await supabase.from("sales_deal_log").insert({ deal_id: id, actor: "admin", actor_name: name, detail: "Vendedor responsável alterado" });
  refresh();
  return { ok: true, message: "Negócio salvo." };
}

/* ---------- Dados de exemplo (homologação) ---------- */
export async function loadSalesDemo(): Promise<AdminState> {
  const { requireAdmin } = await import("@/lib/admin");
  const { supabase } = await requireAdmin();
  const { seedSalesDemo } = await import("@/lib/sales-demo");
  const err = await seedSalesDemo(supabase, "Administrador");
  if (err) return fail(err);
  refresh();
  return { ok: true, message: "Dados de exemplo carregados: 3 vendedores, 15 empresas em todas as etapas e 3 clientes com vencimento." };
}
export async function deleteSalesDemo(): Promise<AdminState> {
  const { requireAdmin } = await import("@/lib/admin");
  const { supabase } = await requireAdmin();
  const { clearSalesDemo } = await import("@/lib/sales-demo");
  const err = await clearSalesDemo(supabase);
  if (err) return fail(err);
  refresh();
  return { ok: true, message: "Dados de exemplo apagados. O que você cadastrou continua." };
}

/** Etapa 4: liga/desliga o bloqueio automático diário (só o administrador; migração 30). */
export async function setAutoBlock(on: boolean): Promise<AdminState> {
  const { supabase, isAdmin, name: who } = await requireSales();
  if (!isAdmin) return fail("Só o administrador muda o bloqueio automático.");
  const { data, error } = await supabase.from("sales_config").update({ auto_block: on, updated_at: new Date().toISOString(), updated_by: who.slice(0, 120) }).eq("id", 1).select("id");
  if (error || !data?.length) return fail(error?.code === "42P01" || error?.code === "PGRST205" ? "Falta rodar a migração 30 no Supabase." : "Não foi possível salvar.");
  refresh();
  return { ok: true, message: on ? "Bloqueio automático ligado: todo dia às 8h." : "Bloqueio automático desligado." };
}

/**
 * Terminar o teste: coloca o valor, registra a 1ª mensalidade cobrada hoje e a 2ª vence em 30 dias
 * (mesmo dia do mês que vem), como o "Pagou hoje · vence em 30 dias" da Central. Depois, todo mês nesse dia.
 */
export async function endClientTrial(_: AdminState, fd: FormData): Promise<AdminState> {
  const { supabase, isAdmin, name: who } = await requireSales();
  if (!isAdmin) return fail("Só o administrador termina o teste.");
  const p = z.object({ id: uuid, amount: z.coerce.number().int().min(1).max(1e9), paid: z.coerce.number().int().min(0).max(1e9) })
    .safeParse({ id: fd.get("id"), amount: String(fd.get("amount") ?? "").replace(/\D/g, ""), paid: String(fd.get("paid") ?? "").trim() === "" ? String(fd.get("amount") ?? "").replace(/\D/g, "") : String(fd.get("paid")).replace(/\D/g, "") || "0" });
  if (!p.success) return fail(p.error.issues[0]?.path[0] === "amount" ? "Informe o valor por mês." : "Dados inválidos.");
  const { id, amount, paid } = p.data;
  const { data: c } = await supabase.from("sales_clients").select("*").eq("id", id).maybeSingle();
  if (!c) return fail("Cliente não encontrado.");
  const cl = c as SalesClient;
  if (!cl.trial_until) return { ok: true, message: "Este cliente já não estava em teste." };
  const { addMonths } = await import("@/lib/closing");
  const today = todayAsuncion();
  // cobrou hoje: a próxima vence em 30 dias; sem cobrar hoje, a 1ª já fica em aberto hoje
  const firstDue = paid > 0 ? addMonths(today, 1) : today;
  const { error } = await supabase.from("sales_clients").update({
    trial_until: null, amount, start_date: today, first_due: firstDue, due_day: Number(firstDue.slice(8, 10)), first_extra: 0, needs_review: false, updated_at: new Date().toISOString(),
  }).eq("id", id);
  if (error) return fail(error.code === "42703" || error.code === "PGRST204" ? "Falta rodar a migração 33 no Supabase." : "Não foi possível terminar o teste.");
  const fmt = firstDue.split("-").reverse().join("/");
  if (paid > 0) {
    await supabase.from("sales_client_payments").insert({ client_id: id, period: `${today.slice(0, 7)}-01`, amount: paid, note: `1ª mensalidade no fim do teste (2ª vence ${fmt})` });
  }
  await clientLog(supabase, id, who, "paid", `Fim do teste · ${paid > 0 ? `cobrou Gs. ${paid.toLocaleString("es-PY")} hoje` : "sem cobrança hoje"} · próximo vencimento ${fmt} · Gs. ${amount.toLocaleString("es-PY")}/mês`);
  let warn = "";
  if (cl.source && cl.source !== "torq" && cl.source !== "outro" && cl.external_id) {
    try {
      const { endCentralTrial } = await import("@/lib/connectors/central-create");
      await endCentralTrial(cl.external_id, { today, due: firstDue, amount, paid });
    } catch (e) {
      warn = ` Não deu para tirar o teste na Central (${e instanceof Error ? e.message : "erro"}): tire lá à mão.`;
    }
  }
  refresh();
  return { ok: true, message: `Teste terminado. ${paid > 0 ? `1ª mensalidade registrada hoje; a 2ª vence em ${fmt}` : "A 1ª mensalidade já está em aberto hoje"}.${warn}` };
}

/** Liga um cliente do Meu Púlpito / Igrejas à conta dele no app (e-mail de login): o bloqueio e a liberação passam a chegar ao app. */
export async function linkPulpitoClient(_: AdminState, fd: FormData): Promise<AdminState> {
  const { supabase, isAdmin, name: who } = await requireSales();
  if (!isAdmin) return fail("Só o administrador liga a conta do cliente.");
  const p = z.object({ id: uuid, email: z.string().trim().toLowerCase().email().max(160) }).safeParse({ id: fd.get("id"), email: fd.get("acct") });
  if (!p.success) return fail(p.error.issues[0]?.path[0] === "email" ? "Informe o e-mail com que o cliente entra no Meu Púlpito." : "Dados inválidos.");
  const { data: c } = await supabase.from("sales_clients").select("id, source, external_id, business_name").eq("id", p.data.id).maybeSingle();
  if (!c) return fail("Cliente não encontrado.");
  if ((c.source !== "pulpito" && c.source !== "igreja") || !c.external_id) return fail("Esse cliente não está ligado ao Meu Púlpito na Central. Toque em Buscar agora e tente de novo.");
  try {
    const { linkPulpitoAccount } = await import("@/lib/connectors/central");
    const { key } = await linkPulpitoAccount(String(c.external_id), p.data.email);
    await supabase.from("sales_clients").update({ link_ref: key, updated_at: new Date().toISOString() }).eq("id", c.id);
    await clientLog(supabase, c.id, who, "system_unblocked", "Conta do Meu Púlpito ligada: o bloqueio e a liberação chegam ao app");
  } catch (e) {
    return fail(`Não deu para ligar: ${e instanceof Error ? e.message : "erro desconhecido"}.`);
  }
  revalidatePath("/comercial/clientes");
  return { ok: true, message: "Conta ligada. Bloquear e liberar este cliente agora suspende e devolve o acesso no Meu Púlpito." };
}
