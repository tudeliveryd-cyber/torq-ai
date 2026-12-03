"use server";

import type { CustomReport } from "@/lib/ai/custom-report";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSales } from "@/lib/sales-auth";
import type { SupabaseClient } from "@supabase/supabase-js";
import { CURRENCIES, MANUAL_STATUS, buildSnapshot, computeTotals, fmtMoney, proposalCode, roundMoney, saleHourRate, type Currency, type ExtraItem, type ModuleInfo, type ProposalSnapshot, type QuoteItem } from "@/lib/proposal";

/* Propostas Inteligentes (evolução dos pedidos de sistema personalizado, migrações 35, 37 e 38).
   Equipe do Painel: login (RLS da equipe). Vendedor: link /v (o servidor confere o link e grava com a chave do servidor).
   Cliente: link /propuesta (só a versão enviada, congelada; nunca custos internos). */

export interface CustomState { ok?: boolean; error?: string; message?: string; id?: string }

const CUSTOM_BUCKET = "sales-custom";
const MAX_PHOTOS = 12;
const MAX_FILES = 8;
const MAX_FILE = 10 * 1024 * 1024;
const uuid = z.string().uuid();
const opt = (fd: FormData, k: string, max: number) => {
  const v = String(fd.get(k) ?? "").trim().slice(0, max);
  return v || null;
};
const num = (v: FormDataEntryValue | null) => {
  const n = Number(String(v ?? "").replace(/\./g, "").replace(",", ".").replace(/[^\d.]/g, ""));
  return Number.isFinite(n) ? n : 0;
};
const missing = (code?: string) => code === "42P01" || code === "PGRST205";
const noColumn = (code?: string) => code === "42703" || code === "PGRST204";
const M38 = "Falta rodar a migração 38 no Supabase (Propostas).";
const refresh = (token?: string) => {
  revalidatePath("/comercial", "layout");
  revalidatePath("/minha-agenda");
  if (token) revalidatePath(`/v/${token}`, "layout");
};
const log = async (db: SupabaseClient, request_id: string, kind: string, actor: string | null, detail?: string | null, version?: number | null) => {
  await db.from("sales_proposal_events").insert({ request_id, kind, actor: actor?.slice(0, 120) ?? null, detail: detail?.slice(0, 2000) ?? null, version: version ?? null });
};

function fields(fd: FormData, es: boolean) {
  const business = String(fd.get("business_name") ?? "").trim();
  const description = String(fd.get("description") ?? "").trim();
  if (business.length < 2) return { error: es ? "Escriba el nombre del cliente o negocio." : "Escreva o nome do cliente ou empresa." };
  if (description.length < 5) return { error: es ? "Describa cómo es el sistema que quiere el cliente." : "Descreva como é o sistema que o cliente quer." };
  return {
    row: {
      business_name: business.slice(0, 160), description: description.slice(0, 5000),
      contact_name: opt(fd, "contact_name", 120), contact_phone: opt(fd, "contact_phone", 30),
    },
  };
}

/** Confere se a foto é mesmo uma imagem (pelos primeiros bytes). */
async function photoBytes(file: FormDataEntryValue | null) {
  if (!(file instanceof File) || file.size === 0 || file.size > 2 * 1024 * 1024) return null;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const { sniffImage } = await import("@/lib/media/server");
  const mime = sniffImage(bytes);
  return mime ? { bytes, mime, ext: mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg" } : null;
}

/** Parâmetros padrão de preço da empresa (migração 38). */
async function defaults(db: SupabaseClient) {
  const { data } = await db.from("sales_config").select("proposal_cost_hour, proposal_margin_pct, proposal_currency, proposal_valid_days, proposal_payment_terms").eq("id", 1).maybeSingle();
  return data as { proposal_cost_hour: number; proposal_margin_pct: number; proposal_currency: Currency; proposal_valid_days: number; proposal_payment_terms: string | null } | null;
}
const withDefaults = (d: Awaited<ReturnType<typeof defaults>>) =>
  d ? { cost_hour: d.proposal_cost_hour, margin_pct: d.proposal_margin_pct, currency: d.proposal_currency, valid_days: d.proposal_valid_days, payment_terms: d.proposal_payment_terms } : {};

/* ---------- Equipe (login do Painel) ---------- */

export async function saveCustomRequest(_: CustomState, fd: FormData): Promise<CustomState> {
  const { supabase, name } = await requireSales("/comercial/personalizados");
  const f = fields(fd, false);
  if ("error" in f) return { error: f.error };
  const id = String(fd.get("id") ?? "");
  const link = (k: string) => (uuid.safeParse(String(fd.get(k) ?? "")).success ? String(fd.get(k)) : null);
  const editing = uuid.safeParse(id).success;
  const extra: Record<string, unknown> = {};
  if (fd.has("project_name")) extra.project_name = opt(fd, "project_name", 160);
  if (fd.has("client_id")) extra.client_id = link("client_id");
  if (fd.has("deal_id") && editing) extra.deal_id = link("deal_id");
  const old = editing ? { ...f.row, updated_at: new Date().toISOString() } : { ...f.row, task_id: link("task_id"), visit_id: link("visit_id"), deal_id: link("deal_id"), author_name: name };
  const run = async (row: Record<string, unknown>) =>
    editing ? supabase.from("sales_custom_requests").update(row).eq("id", id).select("id").single() : supabase.from("sales_custom_requests").insert(row).select("id").single();
  let { data, error } = await run(editing ? { ...old, ...extra } : { ...old, ...extra, ...withDefaults(await defaults(supabase)) });
  // Migração 38 ainda não rodada: grava só os campos antigos
  if (error && noColumn(error.code)) ({ data, error } = await run(old));
  if (error || !data) return { error: missing(error?.code) ? "Falta rodar a migração 35 no Supabase." : "Não foi possível salvar o pedido." };
  if (!editing) await log(supabase, data.id, "created", name);
  refresh();
  return { ok: true, id: data.id, message: editing ? "Dados salvos." : "Proposta criada." };
}

export async function addCustomPhoto(fd: FormData): Promise<CustomState> {
  const { supabase } = await requireSales("/comercial/personalizados");
  const id = String(fd.get("request_id") ?? "");
  if (!uuid.safeParse(id).success) return { error: "Pedido inválido." };
  const p = await photoBytes(fd.get("photo"));
  if (!p) return { error: "A foto não pôde ser lida. Tente outra." };
  const { count } = await supabase.from("sales_custom_request_photos").select("id", { count: "exact", head: true }).eq("request_id", id);
  if ((count ?? 0) >= MAX_PHOTOS) return { error: `Limite de ${MAX_PHOTOS} fotos por pedido.` };
  const path = `${id}/${randomUUID()}.${p.ext}`;
  const { error: up } = await supabase.storage.from(CUSTOM_BUCKET).upload(path, p.bytes, { contentType: p.mime, upsert: false });
  if (up) return { error: "Não foi possível enviar a foto." };
  const { error } = await supabase.from("sales_custom_request_photos").insert({ request_id: id, storage_path: path });
  if (error) {
    await supabase.storage.from(CUSTOM_BUCKET).remove([path]);
    return { error: "Não foi possível salvar a foto." };
  }
  refresh();
  return { ok: true };
}

export async function setCustomLogo(fd: FormData): Promise<CustomState> {
  const { supabase } = await requireSales("/comercial/personalizados");
  const id = String(fd.get("request_id") ?? "");
  if (!uuid.safeParse(id).success) return { error: "Pedido inválido." };
  const remove = fd.get("remove") === "1";
  const p = remove ? null : await photoBytes(fd.get("logo"));
  if (!remove && (!p || (p.mime !== "image/png" && p.mime !== "image/jpeg"))) return { error: "O logo não pôde ser lido. Use uma imagem PNG ou JPG." };
  const path = `${id}/logo-${Date.now()}.${remove ? "none" : p!.ext}`;
  const { error } = await supabase.storage.from(CUSTOM_BUCKET).upload(path, remove ? new Uint8Array([0]) : p!.bytes, { contentType: remove ? "text/plain" : p!.mime, upsert: false });
  if (error) return { error: remove ? "Não foi possível tirar o logo." : "Não foi possível enviar o logo." };
  refresh();
  return { ok: true, message: remove ? "Logo removido." : "Logo salvo." };
}

export async function removeCustomPhoto(fd: FormData) {
  const { supabase } = await requireSales("/comercial/personalizados");
  const id = Number(fd.get("photo_id"));
  if (!Number.isInteger(id)) return;
  const { data } = await supabase.from("sales_custom_request_photos").select("storage_path").eq("id", id).maybeSingle();
  if (!data) return;
  const { error } = await supabase.from("sales_custom_request_photos").delete().eq("id", id);
  if (!error) await supabase.storage.from(CUSTOM_BUCKET).remove([data.storage_path]);
  refresh();
}

/* ---------- Itens, condições e custos ---------- */

function parseJsonList(v: FormDataEntryValue | null): unknown[] {
  if (typeof v !== "string" || !v.trim()) return [];
  try {
    const arr = JSON.parse(v);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}
const money = (v: unknown) => Math.max(0, Math.min(1e12, Math.round(Number(String(v ?? "").replace(/[^\d.]/g, "")) || 0)));
function quoteItems(v: FormDataEntryValue | null): QuoteItem[] {
  return parseJsonList(v).slice(0, 60).map((i0) => {
    const i = (i0 ?? {}) as Record<string, unknown>;
    const hours = Number(i.hours);
    return {
      title: String(i.title ?? "").trim().slice(0, 160),
      description: String(i.description ?? "").trim().slice(0, 1500),
      amount: money(i.amount),
      // horas (o valor acompanha o valor da hora) e se o valor foi mudado à mão
      ...(hours > 0 && hours <= 10000 ? { hours: Math.round(hours * 10) / 10, ...(i.manual ? { manual: true } : {}) } : {}),
    };
  }).filter((i) => i.title.length > 0);
}
function extraItems(v: FormDataEntryValue | null): ExtraItem[] {
  return parseJsonList(v).slice(0, 20).map((i0) => {
    const i = (i0 ?? {}) as Record<string, unknown>;
    return { title: String(i.title ?? "").trim().slice(0, 160), description: String(i.description ?? "").trim().slice(0, 800), amount: money(i.amount), ...(i.monthly ? { monthly: true } : {}) };
  }).filter((i) => i.title.length > 0);
}
function moduleList(v: FormDataEntryValue | null): ModuleInfo[] {
  return parseJsonList(v).slice(0, 30).map((m0) => {
    const m = (m0 ?? {}) as Record<string, unknown>;
    const features = Array.isArray(m.features) ? m.features.map((x) => String(x ?? "").trim().slice(0, 200)).filter(Boolean).slice(0, 40) : [];
    return { name: String(m.name ?? "").trim().slice(0, 160), description: String(m.description ?? "").trim().slice(0, 1000), features };
  }).filter((m) => m.name.length > 0);
}

/** Salva a proposta (rascunho). Depois de enviada, o que o cliente viu fica congelado na versão; aqui só muda o rascunho. */
export async function updateCustomQuote(_: CustomState, fd: FormData): Promise<CustomState> {
  const { supabase, name } = await requireSales("/comercial/personalizados");
  const id = String(fd.get("id") ?? "");
  if (!uuid.safeParse(id).success) return { error: "Pedido inválido." };
  const { data: cur, error: readErr } = await supabase.from("sales_custom_requests").select("status, current_version").eq("id", id).maybeSingle();
  if (readErr) return { error: noColumn(readErr.code) ? M38 : "Não foi possível salvar." };
  if (!cur) return { error: "Proposta não encontrada." };
  if (["approved", "converted"].includes(cur.status)) return { error: "Proposta já aprovada pelo cliente: não dá mais para mudar os valores." };
  const items = quoteItems(fd.get("quote_items"));
  const extras = extraItems(fd.get("extras"));
  const dType = ["pct", "amount"].includes(String(fd.get("discount_type"))) ? String(fd.get("discount_type")) : null;
  const dValue = dType ? Math.max(0, num(fd.get("discount_value"))) : null;
  if (dType === "pct" && (dValue ?? 0) > 100) return { error: "O desconto não pode passar de 100%." };
  const raw = money(fd.get("quote_amount"));
  const totals = computeTotals(items.length ? items : raw ? [{ amount: raw }] : [], extras, dType, dValue);
  const days = Math.round(num(fd.get("quote_days")));
  const valid = Math.round(num(fd.get("valid_days")));
  const currency = (CURRENCIES.includes(String(fd.get("currency")) as Currency) ? String(fd.get("currency")) : "PYG") as Currency;
  // Status: os manuais vêm do formulário; mexer numa proposta já enviada passa para "Em negociação"
  const picked = String(fd.get("status") ?? "");
  let status = cur.status as string;
  if ((MANUAL_STATUS as readonly string[]).includes(picked) && picked !== String(fd.get("status_was") ?? cur.status)) status = picked;
  else if (["sent", "viewed", "changes", "expired"].includes(cur.status)) status = "negotiating";
  const row: Record<string, unknown> = {
    status, quote_amount: totals.total || null, quote_items: items.length ? items : null, extras: extras.length ? extras : null,
    discount_type: dType, discount_value: dValue, quote_days: days >= 1 && days <= 730 ? days : null,
    payment_terms: opt(fd, "payment_terms", 2000), valid_days: valid >= 1 && valid <= 180 ? valid : 15,
    includes: opt(fd, "includes", 3000), excludes: opt(fd, "excludes", 3000), quote_notes: opt(fd, "quote_notes", 2000),
    project_name: opt(fd, "project_name", 160), intro: opt(fd, "intro", 4000), tech_spec: opt(fd, "tech_spec", 12000), technologies: opt(fd, "technologies", 1000),
    currency, scenario: ["min", "rec", "max"].includes(String(fd.get("scenario"))) ? String(fd.get("scenario")) : null,
    updated_at: new Date().toISOString(),
  };
  if (fd.has("cost_hour")) row.cost_hour = num(fd.get("cost_hour")) || null;
  if (fd.has("margin_pct")) {
    const m = num(fd.get("margin_pct"));
    row.margin_pct = m >= 0 && m < 95 ? m : null;
  }
  if (fd.has("other_costs")) row.other_costs = num(fd.get("other_costs")) || null;
  if (fd.has("modules")) { const ml = moduleList(fd.get("modules")); row.modules = ml.length ? ml : null; }
  const { error } = await supabase.from("sales_custom_requests").update(row).eq("id", id);
  if (error) return { error: noColumn(error.code) ? M38 : "Não foi possível salvar." };
  await log(supabase, id, status !== cur.status ? "status" : "saved", name, `Total ${fmtMoney(totals.total, currency)}${status !== cur.status ? ` · status: ${status}` : ""}`);
  refresh();
  return { ok: true, message: cur.current_version > 0 ? "Salvo. Para o cliente ver as mudanças, envie a nova versão." : "Salvo." };
}

/** Parâmetros padrão de preço da empresa (só administradores). */
export async function saveProposalDefaults(_: CustomState, fd: FormData): Promise<CustomState> {
  const { supabase, isAdmin } = await requireSales("/comercial/personalizados");
  if (!isAdmin) return { error: "Só administradores mudam os parâmetros da empresa." };
  const cost = num(fd.get("proposal_cost_hour"));
  const margin = num(fd.get("proposal_margin_pct"));
  const valid = Math.round(num(fd.get("proposal_valid_days")));
  const currency = CURRENCIES.includes(String(fd.get("proposal_currency")) as Currency) ? String(fd.get("proposal_currency")) : "PYG";
  if (!(cost > 0) || margin < 0 || margin >= 95 || valid < 1 || valid > 180) return { error: "Confira os valores (margem entre 0 e 94%, validade entre 1 e 180 dias)." };
  const { error } = await supabase.from("sales_config").update({
    proposal_cost_hour: cost, proposal_margin_pct: margin, proposal_currency: currency, proposal_valid_days: valid,
    proposal_payment_terms: opt(fd, "proposal_payment_terms", 2000), updated_at: new Date().toISOString(),
  }).eq("id", 1);
  if (error) return { error: noColumn(error.code) ? M38 : "Não foi possível salvar." };
  refresh();
  return { ok: true, message: "Parâmetros salvos. Valem para as novas propostas." };
}

/* ---------- Arquivos (PDF, Word, texto) e análise com IA ---------- */

const EXT_MIME: Record<string, string> = { pdf: "application/pdf", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", txt: "text/plain" };

async function checkFile(bytes: Uint8Array, ext: string) {
  if (bytes.length === 0 || bytes.length > MAX_FILE) return false;
  if (ext === "pdf") return String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-";
  if (ext === "docx") return (await import("@/lib/docx-text")).isDocx(bytes);
  if (ext === "txt") return !bytes.slice(0, 4096).includes(0);
  return false;
}

async function attachFile(db: SupabaseClient, id: string, path: string, name: string, actor: string): Promise<CustomState> {
  const m = new RegExp(`^${id}/doc-[0-9a-f-]{36}\\.(pdf|docx|txt)$`).exec(path);
  if (!m) return { error: "Arquivo inválido." };
  const ext = m[1];
  const { count } = await db.from("sales_custom_request_files").select("id", { count: "exact", head: true }).eq("request_id", id);
  const { data: file } = await db.storage.from(CUSTOM_BUCKET).download(path);
  const bytes = file ? new Uint8Array(await file.arrayBuffer()) : null;
  if ((count ?? 0) >= MAX_FILES || !bytes || !(await checkFile(bytes, ext))) {
    await db.storage.from(CUSTOM_BUCKET).remove([path]);
    return { error: (count ?? 0) >= MAX_FILES ? `Limite de ${MAX_FILES} arquivos por proposta.` : "O arquivo não pôde ser lido (PDF, Word .docx ou texto, até 10 MB)." };
  }
  const clean = name.replace(/[\r\n]/g, " ").slice(0, 200) || `documento.${ext}`;
  const { error } = await db.from("sales_custom_request_files").insert({ request_id: id, storage_path: path, name: clean, size: bytes.length, mime: EXT_MIME[ext] });
  if (error) {
    await db.storage.from(CUSTOM_BUCKET).remove([path]);
    return { error: missing(error.code) ? M38 : "Não foi possível guardar o arquivo." };
  }
  await log(db, id, "file", actor, clean);
  return { ok: true, message: "Arquivo anexado. Toque em “Analisar projeto com IA”." };
}

/** O arquivo já foi enviado pelo navegador para o armazenamento; aqui confere e guarda na proposta. */
export async function attachCustomFile(fd: FormData): Promise<CustomState> {
  const { supabase, name } = await requireSales("/comercial/personalizados");
  const id = String(fd.get("request_id") ?? "");
  if (!uuid.safeParse(id).success) return { error: "Pedido inválido." };
  const r = await attachFile(supabase, id, String(fd.get("path") ?? ""), String(fd.get("name") ?? ""), name);
  refresh();
  return r;
}

export async function removeCustomFile(fd: FormData) {
  const { supabase } = await requireSales("/comercial/personalizados");
  const fileId = Number(fd.get("file_id"));
  if (!Number.isInteger(fileId)) return;
  const { data } = await supabase.from("sales_custom_request_files").select("request_id, storage_path").eq("id", fileId).maybeSingle();
  if (!data) return;
  const { error } = await supabase.from("sales_custom_request_files").delete().eq("id", fileId);
  if (!error) {
    await supabase.storage.from(CUSTOM_BUCKET).remove([data.storage_path]);
    await supabase.from("sales_custom_requests").update({ spec_path: null, spec_name: null, spec_size: null }).eq("id", data.request_id).eq("spec_path", data.storage_path);
  }
  refresh();
}

/** Botão “Analisar projeto com IA”. */
export async function generateCustomReport(_: CustomState, fd: FormData): Promise<CustomState & { pending?: boolean }> {
  const id = String(fd.get("request_id") ?? "");
  if (!uuid.safeParse(id).success) return { error: "Pedido inválido." };
  const r = await startAnalysis(id);
  return r.error ? { error: r.error } : { ok: true, pending: true, message: "Análise começou." };
}

/** Junta documentos e fotos e manda para a IA em segundo plano. Guarda o código do trabalho em ai_report._job. */
async function startAnalysis(id: string): Promise<{ error?: string }> {
  const { supabase, user } = await requireSales("/comercial/personalizados");
  const { isOpenAIConfigured } = await import("@/lib/ai/openai");
  if (!isOpenAIConfigured()) return { error: "A IA não está configurada (falta a chave da OpenAI)." };
  const { data: r } = await supabase.from("sales_custom_requests").select("*").eq("id", id).maybeSingle();
  if (!r) return { error: "Pedido não encontrado." };
  const cur = (r.ai_report ?? null) as CustomReport | null;
  if (cur?._job && cur._started && Date.now() - new Date(cur._started).getTime() < 15 * 60e3) return {};
  const { data: fileRows } = await supabase.from("sales_custom_request_files").select("storage_path, name, mime").eq("request_id", id).order("created_at");
  const { data: photoRows } = await supabase.from("sales_custom_request_photos").select("storage_path").eq("request_id", id).order("created_at").limit(6);
  const docs = (fileRows ?? []) as { storage_path: string; name: string | null; mime: string | null }[];
  if (!docs.length && r.spec_path) docs.push({ storage_path: r.spec_path, name: r.spec_name, mime: "application/pdf" });
  const files: { name: string; kind: "pdf" | "text"; base64?: string; text?: string }[] = [];
  let budget = 30 * 1024 * 1024;
  for (const d of docs) {
    const { data: blob } = await supabase.storage.from(CUSTOM_BUCKET).download(d.storage_path);
    if (!blob || blob.size > budget) continue;
    budget -= blob.size;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const nm = d.name ?? d.storage_path.split("/").pop() ?? "documento";
    if (d.storage_path.endsWith(".pdf")) files.push({ name: nm, kind: "pdf", base64: Buffer.from(bytes).toString("base64") });
    else if (d.storage_path.endsWith(".docx")) {
      const text = (await import("@/lib/docx-text")).docxText(bytes);
      if (text) files.push({ name: nm, kind: "text", text });
    } else files.push({ name: nm, kind: "text", text: Buffer.from(bytes).toString("utf8") });
  }
  const images: { mime: string; base64: string }[] = [];
  for (const p of (photoRows ?? []) as { storage_path: string }[]) {
    const { data: blob } = await supabase.storage.from(CUSTOM_BUCKET).download(p.storage_path);
    if (!blob) continue;
    const ext = p.storage_path.split(".").pop();
    images.push({ mime: ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg", base64: Buffer.from(await blob.arrayBuffer()).toString("base64") });
  }
  try {
    const { startReport } = await import("@/lib/ai/custom-report");
    const job = await startReport({ business: r.business_name, description: r.description, files, images, userId: user.id });
    const prev = cur && !cur._job ? cur : cur ? (({ _job, _started, ...rest }) => (void _job, void _started, rest))(cur) : {};
    const { error } = await supabase.from("sales_custom_requests").update({ ai_report: { ...prev, _job: job, _started: new Date().toISOString() } }).eq("id", id);
    if (error) return { error: "Não foi possível começar a análise." };
    return {};
  } catch (e) {
    console.error("[proposta] análise (início)", e);
    return { error: "A IA não conseguiu começar a análise agora. Tente de novo em alguns minutos." };
  }
}

/** Consulta a análise em segundo plano. Quando fica pronta, guarda e preenche a proposta onde estiver vazio. */
export async function pollCustomReport(id: string): Promise<CustomState & { pending?: boolean }> {
  if (!uuid.safeParse(id).success) return { error: "Pedido inválido." };
  const { supabase, name } = await requireSales("/comercial/personalizados");
  const { data: r } = await supabase.from("sales_custom_requests").select("*").eq("id", id).maybeSingle();
  if (!r) return { error: "Pedido não encontrado." };
  const cur = (r.ai_report ?? null) as CustomReport | null;
  if (!cur?._job) return { ok: true };
  const { _job: job, _started: started, ...prev } = cur;
  const clear = async () => { await supabase.from("sales_custom_requests").update({ ai_report: (prev as CustomReport).summary ? prev : null }).eq("id", id); };
  try {
    const { fetchReport, scenarioHours } = await import("@/lib/ai/custom-report");
    const res = await fetchReport(job);
    if (res.status === "pending") {
      if (started && Date.now() - new Date(started).getTime() > 20 * 60e3) { await clear(); refresh(); return { error: "A análise demorou demais. Tente de novo." }; }
      return { pending: true };
    }
    if (res.status === "failed") {
      console.error("[proposta] análise falhou", res.reason);
      await clear(); refresh();
      return { error: "A IA não conseguiu terminar a análise. Tente de novo em alguns minutos." };
    }
    const report = res.report;
    // Preenche a proposta só onde ainda está vazio (não apaga o que a equipe já escreveu)
    const fill: Record<string, unknown> = { ai_report: report, ai_report_at: new Date().toISOString(), updated_at: new Date().toISOString() };
    if ("project_name" in r) {
      if (!r.project_name && report.project_name) fill.project_name = report.project_name.slice(0, 160);
      if (!r.intro && report.intro_es) fill.intro = report.intro_es.slice(0, 4000);
      if (!r.tech_spec && report.tech_spec_es) fill.tech_spec = report.tech_spec_es.slice(0, 12000);
      if (!r.technologies && report.technologies?.length) fill.technologies = report.technologies.join(", ").slice(0, 1000);
      if (!r.includes && report.includes_es) fill.includes = report.includes_es.slice(0, 3000);
      if (!r.excludes && report.excludes_es) fill.excludes = report.excludes_es.slice(0, 3000);
      if (!r.quote_days && report.days_rec) fill.quote_days = Math.min(730, report.days_rec);
      if (!(Array.isArray(r.modules) && r.modules.length) && report.modules?.length)
        fill.modules = report.modules.slice(0, 30).map((m) => ({ name: m.name.slice(0, 160), description: m.description.slice(0, 1000), features: (m.features ?? []).map((f) => f.name.slice(0, 200)).slice(0, 40) }));
      // Itens ainda vazios: já monta o cenário recomendado (horas × valor da hora), a equipe só revisa
      const hasItems = Array.isArray(r.quote_items) && r.quote_items.length > 0;
      const rate = saleHourRate(Number(r.cost_hour) || 0, Number(r.margin_pct ?? 40), (r.currency as Currency) ?? "PYG");
      if (!hasItems && rate && report.quote_items?.length) {
        const items = report.quote_items.filter((i) => i.hours).slice(0, 40).map((i) => ({ title: i.title.slice(0, 160), description: (i.description ?? "").slice(0, 1500), hours: i.hours, amount: roundMoney((i.hours ?? 0) * rate, (r.currency as Currency) ?? "PYG") }));
        if (items.length) {
          fill.quote_items = items;
          fill.scenario = "rec";
          fill.quote_amount = computeTotals(items, Array.isArray(r.extras) ? r.extras as ExtraItem[] : [], r.discount_type, r.discount_value).total || null;
        }
      }
      if (r.status === "draft") fill.status = "review";
    }
    // Só grava se ninguém começou outra análise no meio tempo
    const { data: ok, error } = await supabase.from("sales_custom_requests").update(fill).eq("id", id).eq("ai_report->>_job", job).select("id").maybeSingle();
    if (error) return { error: "Não foi possível guardar a análise." };
    if (ok) {
      const { count: docs } = await supabase.from("sales_custom_request_files").select("id", { count: "exact", head: true }).eq("request_id", id);
      await log(supabase, id, "ai", name, `${docs ?? 0} documento(s) · cerca de ${scenarioHours(report, "rec")} h no cenário recomendado`);
    }
    refresh();
    return { ok: true, message: "Análise pronta. Revise os itens e os valores." };
  } catch (e) {
    console.error("[proposta] análise (consulta)", e);
    if (started && Date.now() - new Date(started).getTime() > 20 * 60e3) { await clear(); refresh(); return { error: "A análise não respondeu. Tente de novo." }; }
    return { pending: true };
  }
}

/** Excluir sem perder (dá para desfazer). */
export async function deleteCustomRequest(fd: FormData) {
  const { supabase } = await requireSales("/comercial/personalizados");
  const id = String(fd.get("id") ?? "");
  if (!uuid.safeParse(id).success) return;
  await supabase.from("sales_custom_requests").update({ deleted_at: fd.get("restore") === "1" ? null : new Date().toISOString() }).eq("id", id);
  refresh();
}

/* ---------- Envio ao cliente: versões congeladas e link ---------- */

export type ShareResult = CustomState & { link?: string; waText?: string; waTextPt?: string; phone?: string | null; version?: number };

/** “Gerar link da proposta”: congela o rascunho como nova versão e gera o link exclusivo dela. */
export async function createCustomShareLink(_: ShareResult, fd: FormData): Promise<ShareResult> {
  const { supabase, name, user } = await requireSales("/comercial/personalizados");
  const id = String(fd.get("id") ?? "");
  if (!uuid.safeParse(id).success) return { error: "Pedido inválido." };
  const { data: r } = await supabase.from("sales_custom_requests").select("*").eq("id", id).maybeSingle();
  if (!r) return { error: "Pedido não encontrado." };
  if (!("current_version" in r)) return { error: M38 };
  if (["approved", "converted"].includes(r.status)) return { error: "Proposta já aprovada pelo cliente: não dá para enviar outra versão." };
  if (!r.quote_amount) return { error: "Coloque os itens e os valores e salve antes de gerar o link." };
  const { data: photoRows } = await supabase.from("sales_custom_request_photos").select("storage_path").eq("request_id", id).order("created_at");
  const version = Number(r.current_version ?? 0) + 1;
  const validDays = Number(r.valid_days) || 15;
  const expires = new Date(Date.now() + validDays * 864e5).toISOString();
  const snapshot = buildSnapshot(r, version, ((photoRows ?? []) as { storage_path: string }[]).map((p) => p.storage_path), expires);
  const { currentLogo } = await import("@/lib/proposal-server");
  snapshot.client_logo = await currentLogo(supabase, id);
  const { randomBytes } = await import("node:crypto");
  const { hashShare } = await import("@/lib/proposal-server");
  const raw = randomBytes(24).toString("base64url");
  const { error: vErr } = await supabase.from("sales_proposal_versions").insert({ request_id: id, version, snapshot, total: snapshot.total, share_hash: hashShare(raw), expires_at: expires, sent_by: name });
  if (vErr) return { error: missing(vErr.code) ? M38 : vErr.code === "23505" ? "Outra pessoa acabou de enviar uma versão. Atualize a página." : "Não foi possível gerar o link." };
  const now = new Date().toISOString();
  await supabase.from("sales_custom_requests").update({
    current_version: version, sent_at: now, status: "sent", share_expires_at: expires,
    client_decision: null, client_decided_at: null, client_name: null, client_comment: null, client_doc: null, client_role: null, client_email: null,
    original_amount: r.original_amount ?? snapshot.total, updated_at: now,
  }).eq("id", id);
  if (r.deal_id) {
    await supabase.from("sales_deals").update({ proposal_at: now, updated_at: now }).eq("id", r.deal_id);
    await supabase.from("sales_deal_log").insert({ deal_id: r.deal_id, actor: "admin", actor_name: name, detail: `Proposta ${proposalCode(r.proposal_no, r.created_at)} v${version} enviada · ${fmtMoney(snapshot.total, snapshot.currency)}` });
  }
  // Tradução ES/PT depois da resposta (o vendedor não espera). O link mostra o português quando ficar pronta.
  const { after } = await import("next/server");
  const { adminClient } = await import("@/lib/supabase/admin");
  const { translateVersion } = await import("@/lib/proposal-server");
  const adm = adminClient();
  if (adm) after(() => translateVersion(adm, id, version, snapshot, user.id).catch((e) => console.error("[proposal-translate]", e)));
  await log(supabase, id, "sent", name, `Versão ${version} · ${fmtMoney(snapshot.total, snapshot.currency)} · vale até ${expires.slice(0, 10)}`, version);
  const { publicOrigin } = await import("@/lib/origin");
  const link = `${await publicOrigin()}/propuesta/${raw}`;
  const first = r.contact_name ? ` ${String(r.contact_name).split(/\s+/)[0]}` : "";
  const what = r.project_name ? `«${r.project_name}»` : `el sistema para ${r.business_name}`;
  const waText = version > 1
    ? `Hola${first}, le enviamos la versión ${version} de la propuesta de ${what}, con los ajustes conversados.\n\nPuede verla y aprobarla aquí:\n${link}\n\nAraújo Tech Sistemas.`
    : `Hola${first}, le enviamos la propuesta de ${what}.\n\nPuede verla, descargar el PDF y aprobarla aquí:\n${link}\n\nCualquier duda, estamos a disposición. Araújo Tech Sistemas.`;
  const ptName = r.project_name;
  const whatPt = ptName ? `«${ptName}»` : `o sistema para ${r.business_name}`;
  const waTextPt = version > 1
    ? `Olá${first}, enviamos a versão ${version} da proposta de ${whatPt}, com os ajustes conversados.\n\nVocê pode ver e aprovar aqui:\n${link}?lang=pt\n\nAraújo Tech Sistemas.`
    : `Olá${first}, enviamos a proposta de ${whatPt}.\n\nVocê pode ver, baixar o PDF e aprovar aqui:\n${link}?lang=pt\n\nQualquer dúvida, estamos à disposição. Araújo Tech Sistemas.`;
  refresh();
  return { ok: true, link, waText, waTextPt, phone: r.contact_phone, version, message: `Versão ${version} enviada. O link vale ${validDays} dias.` };
}

/** Traduz de novo a versão enviada (quando a tradução falhou ou não começou). */
export async function retryProposalTranslation(fd: FormData): Promise<CustomState> {
  const { supabase, user } = await requireSales("/comercial/personalizados");
  const id = String(fd.get("id") ?? "");
  if (!uuid.safeParse(id).success) return { error: "Pedido inválido." };
  const { data: r } = await supabase.from("sales_custom_requests").select("current_version").eq("id", id).maybeSingle();
  if (!r?.current_version) return { error: "Ainda não há versão enviada." };
  const { data: v } = await supabase.from("sales_proposal_versions").select("snapshot").eq("request_id", id).eq("version", r.current_version).maybeSingle();
  if (!v) return { error: "Versão não encontrada." };
  const { adminClient } = await import("@/lib/supabase/admin");
  const adm = adminClient();
  if (!adm) return { error: "Não foi possível traduzir agora." };
  if (!process.env.OPENAI_API_KEY) return { error: "A chave da OpenAI não está configurada neste ambiente." };
  const { resetTranslation, translateVersion } = await import("@/lib/proposal-server");
  await resetTranslation(adm, id, r.current_version);
  const { after } = await import("next/server");
  const version = Number(r.current_version);
  after(() => translateVersion(adm, id, version, v.snapshot as ProposalSnapshot, user.id).catch((e) => console.error("[proposal-translate]", e)));
  refresh();
  return { ok: true, message: "Traduzindo. Fica pronto em 1 a 2 minutos." };
}

/** Gera um novo link para a versão atual (o anterior para de funcionar). Não muda o conteúdo. */
export async function renewProposalLink(_: ShareResult, fd: FormData): Promise<ShareResult> {
  const { supabase, name } = await requireSales("/comercial/personalizados");
  const id = String(fd.get("id") ?? "");
  if (!uuid.safeParse(id).success) return { error: "Pedido inválido." };
  const { data: r } = await supabase.from("sales_custom_requests").select("current_version, valid_days, contact_phone, contact_name, project_name, status").eq("id", id).maybeSingle();
  if (!r?.current_version) return { error: "Ainda não há versão enviada." };
  const { randomBytes } = await import("node:crypto");
  const { hashShare } = await import("@/lib/proposal-server");
  const raw = randomBytes(24).toString("base64url");
  const expires = new Date(Date.now() + (Number(r.valid_days) || 15) * 864e5).toISOString();
  const { error } = await supabase.from("sales_proposal_versions").update({ share_hash: hashShare(raw), expires_at: expires }).eq("request_id", id).eq("version", r.current_version);
  if (error) return { error: "Não foi possível gerar o link." };
  await supabase.from("sales_custom_requests").update({ share_expires_at: expires, ...(r.status === "expired" ? { status: "sent" } : {}) }).eq("id", id);
  await log(supabase, id, "link", name, `Versão ${r.current_version} · vale até ${expires.slice(0, 10)}`, r.current_version);
  const { publicOrigin } = await import("@/lib/origin");
  const link = `${await publicOrigin()}/propuesta/${raw}`;
  const first = r.contact_name ? ` ${String(r.contact_name).split(/\s+/)[0]}` : "";
  refresh();
  return { ok: true, link, phone: r.contact_phone, version: r.current_version, waText: `Hola${first}, le reenviamos el enlace de la propuesta${r.project_name ? ` «${r.project_name}»` : ""}:\n${link}\n\nAraújo Tech Sistemas.`, waTextPt: `Olá${first}, reenviamos o link da proposta${r.project_name ? ` «${r.project_name}»` : ""}:\n${link}?lang=pt\n\nAraújo Tech Sistemas.`, message: "Novo link gerado. O anterior parou de funcionar." };
}

/* ---------- Depois da resposta: retorno na agenda e conversão em projeto ---------- */

export async function scheduleProposalFollowUp(_: CustomState, fd: FormData): Promise<CustomState> {
  const { supabase, name } = await requireSales("/comercial/personalizados");
  const id = String(fd.get("id") ?? "");
  if (!uuid.safeParse(id).success) return { error: "Pedido inválido." };
  const { asuncionInstant } = await import("@/lib/sales");
  const when = asuncionInstant(String(fd.get("date") ?? ""), String(fd.get("time") ?? ""));
  if (!when) return { error: "Escolha o dia e a hora do retorno." };
  if (new Date(when).getTime() < Date.now() - 3600e3) return { error: "O retorno não pode ser no passado." };
  const kind = ["call", "visit", "whatsapp"].includes(String(fd.get("kind"))) ? String(fd.get("kind")) : "call";
  const note = opt(fd, "note", 500);
  const { data: r } = await supabase.from("sales_custom_requests").select("business_name, contact_name, contact_phone, deal_id, visit_id, rep_id, proposal_no, created_at, status").eq("id", id).maybeSingle();
  if (!r) return { error: "Proposta não encontrada." };
  const reason = [`Negociar proposta ${proposalCode(r.proposal_no, r.created_at)}`, note].filter(Boolean).join(" · ");
  let where = "";
  const { data: deal } = r.deal_id ? await supabase.from("sales_deals").select("*").eq("id", r.deal_id).maybeSingle() : { data: null };
  const repId = r.rep_id ?? deal?.rep_id ?? null;
  if (deal && repId) {
    const { data: from } = r.visit_id ? await supabase.from("sales_visits").select("*").eq("id", r.visit_id).maybeSingle() : { data: null };
    const { createFollowUp } = await import("@/lib/sales-deal");
    const vid = await createFollowUp(supabase, deal, from, { when, kind, reason, repId }, { kind: "admin", name, lang: "pt" });
    if (!vid) return { error: "Não foi possível agendar na agenda do vendedor." };
    where = "agenda do vendedor";
  } else {
    const { error } = await supabase.from("sales_owner_tasks").insert({
      kind: kind === "visit" ? "visit" : "call", title: `Retorno: ${r.business_name}`.slice(0, 160), starts_at: when,
      contact_name: r.contact_name, contact_phone: r.contact_phone, notes: reason.slice(0, 1000),
    });
    if (error) return { error: "Não foi possível agendar na Minha agenda." };
    where = "Minha agenda";
  }
  if (["sent", "viewed", "changes"].includes(r.status)) await supabase.from("sales_custom_requests").update({ status: "negotiating" }).eq("id", id);
  const { fmtDateTime } = await import("@/lib/sales-labels");
  await log(supabase, id, "followup", name, `${fmtDateTime(when, "pt")} · ${where}${note ? ` · ${note}` : ""}`);
  refresh();
  return { ok: true, message: `Retorno agendado na ${where}.` };
}

export async function convertProposal(_: CustomState, fd: FormData): Promise<CustomState> {
  const { supabase, name } = await requireSales("/comercial/personalizados");
  const id = String(fd.get("id") ?? "");
  if (!uuid.safeParse(id).success) return { error: "Pedido inválido." };
  const { data: r } = await supabase.from("sales_custom_requests").select("*").eq("id", id).maybeSingle();
  if (!r) return { error: "Proposta não encontrada." };
  if (r.status !== "approved") return { error: "Só dá para converter uma proposta aprovada pelo cliente." };
  const now = new Date().toISOString();
  const amount = Number(r.final_amount ?? r.quote_amount ?? 0);
  const project = r.project_name || `Sistema para ${r.business_name}`;
  const code = proposalCode(r.proposal_no, r.created_at);
  const { data: ok, error } = await supabase.from("sales_custom_requests").update({ status: "converted", converted_at: now, updated_at: now }).eq("id", id).eq("status", "approved").select("id").maybeSingle();
  if (error || !ok) return { error: "Não foi possível converter." };
  // Negócio fechado (sem criar mensalidade: o projeto é um valor único)
  if (r.deal_id) {
    const { data: deal } = await supabase.from("sales_deals").select("stage, won_at").eq("id", r.deal_id).maybeSingle();
    if (deal && deal.stage !== "won") {
      await supabase.from("sales_deals").update({ stage: "won", stage_changed_at: now, won_at: deal.won_at ?? now, won_amount: Math.round(amount), won_plan: `Sistema a medida · ${project}`.slice(0, 120), updated_at: now }).eq("id", r.deal_id);
      const { STAGE } = await import("@/lib/sales-labels");
      const from = STAGE.pt[deal.stage as keyof typeof STAGE.pt] ?? deal.stage;
      await supabase.from("sales_deal_log").insert({ deal_id: r.deal_id, actor: "admin", actor_name: name, from_stage: deal.stage, to_stage: "won", detail: `${from} → ${STAGE.pt.won} · Proposta ${code} aprovada · ${fmtMoney(amount, r.currency)}` });
    }
  }
  // Projeto: tarefa de início na Minha agenda de quem converteu
  const start = String(fd.get("start") ?? "");
  const { asuncionInstant, todayAsuncion } = await import("@/lib/sales");
  const day = /^\d{4}-\d{2}-\d{2}$/.test(start) ? start : new Date(Date.now() + 864e5).toISOString().slice(0, 10);
  const startsAt = asuncionInstant(day, "09:00") ?? asuncionInstant(todayAsuncion(), "09:00");
  await supabase.from("sales_owner_tasks").insert({
    kind: "task", title: `Início do projeto: ${project}`.slice(0, 160), starts_at: startsAt, contact_name: r.contact_name, contact_phone: r.contact_phone,
    notes: `Proposta ${code} v${r.accepted_version ?? r.current_version} aprovada por ${r.client_name ?? "cliente"} · ${fmtMoney(amount, r.currency)}${r.quote_days ? ` · prazo ${r.quote_days} dias` : ""}`.slice(0, 1000),
  });
  await log(supabase, id, "converted", name, `${project} · ${fmtMoney(amount, r.currency)}${r.deal_id ? " · negócio marcado como fechado" : ""}`);
  refresh();
  return { ok: true, message: r.deal_id ? "Projeto criado e negócio marcado como fechado." : "Projeto criado na Minha agenda." };
}

/* ---------- Vendedor (link /v/[token]) ---------- */

async function repContext(fd: FormData) {
  const { repFromToken } = await import("@/lib/sales");
  const { adminClient } = await import("@/lib/supabase/admin");
  const token = String(fd.get("t") ?? "");
  const rep = await repFromToken(token);
  const admin = adminClient();
  if (!rep || !admin) return null;
  return { token, rep, admin };
}
const BAD_LINK = "El enlace no es válido o venció. Pida uno nuevo al administrador.";

export async function repSaveCustomRequest(_: CustomState, fd: FormData): Promise<CustomState> {
  const c = await repContext(fd);
  if (!c) return { error: BAD_LINK };
  const f = fields(fd, true);
  if ("error" in f) return { error: f.error };
  const visitId = String(fd.get("visit") ?? "");
  if (!uuid.safeParse(visitId).success) return { error: BAD_LINK };
  const { data: visit } = await c.admin.from("sales_visits").select("id, deal_id, deleted_at").eq("id", visitId).eq("rep_id", c.rep.id).maybeSingle();
  if (!visit || visit.deleted_at) return { error: BAD_LINK };
  const row = { ...f.row, visit_id: visit.id, deal_id: visit.deal_id, rep_id: c.rep.id, author_name: c.rep.name };
  let { data, error } = await c.admin.from("sales_custom_requests").insert({ ...row, project_name: opt(fd, "project_name", 160), ...withDefaults(await defaults(c.admin)) }).select("id").single();
  if (error && noColumn(error.code)) ({ data, error } = await c.admin.from("sales_custom_requests").insert(row).select("id").single());
  if (error || !data) return { error: "No se pudo guardar. Intente de nuevo." };
  await log(c.admin, data.id, "created", c.rep.name, "Pedido do vendedor (link)");
  refresh(c.token);
  return { ok: true, id: data.id, message: "Pedido enviado." };
}

export async function repAddCustomPhoto(fd: FormData): Promise<CustomState> {
  const c = await repContext(fd);
  if (!c) return { error: BAD_LINK };
  const id = String(fd.get("request_id") ?? "");
  if (!uuid.safeParse(id).success) return { error: BAD_LINK };
  // Só nos pedidos que o próprio vendedor criou
  const { data: req } = await c.admin.from("sales_custom_requests").select("id").eq("id", id).eq("rep_id", c.rep.id).maybeSingle();
  if (!req) return { error: BAD_LINK };
  const p = await photoBytes(fd.get("photo"));
  if (!p) return { error: "No se pudo leer la foto. Pruebe con otra." };
  const { count } = await c.admin.from("sales_custom_request_photos").select("id", { count: "exact", head: true }).eq("request_id", id);
  if ((count ?? 0) >= MAX_PHOTOS) return { error: `Máximo ${MAX_PHOTOS} fotos por pedido.` };
  const path = `${id}/${randomUUID()}.${p.ext}`;
  const { error: up } = await c.admin.storage.from(CUSTOM_BUCKET).upload(path, p.bytes, { contentType: p.mime, upsert: false });
  if (up) return { error: "No se pudo enviar la foto." };
  const { error } = await c.admin.from("sales_custom_request_photos").insert({ request_id: id, storage_path: path });
  if (error) {
    await c.admin.storage.from(CUSTOM_BUCKET).remove([path]);
    return { error: "No se pudo guardar la foto." };
  }
  refresh(c.token);
  return { ok: true };
}

/** Vendedor: autorização para enviar um documento (PDF/Word/texto) direto ao armazenamento, só no próprio pedido. */
export async function repFileUploadUrl(fd: FormData): Promise<CustomState & { path?: string; uploadToken?: string }> {
  const c = await repContext(fd);
  if (!c) return { error: BAD_LINK };
  const id = String(fd.get("request_id") ?? "");
  const ext = String(fd.get("ext") ?? "");
  if (!uuid.safeParse(id).success || !EXT_MIME[ext]) return { error: "Archivo no permitido (PDF, Word .docx o texto)." };
  const { data: req } = await c.admin.from("sales_custom_requests").select("id").eq("id", id).eq("rep_id", c.rep.id).maybeSingle();
  if (!req) return { error: BAD_LINK };
  const path = `${id}/doc-${randomUUID()}.${ext}`;
  const { data, error } = await c.admin.storage.from(CUSTOM_BUCKET).createSignedUploadUrl(path);
  if (error || !data) return { error: "No se pudo preparar el envío." };
  return { ok: true, path, uploadToken: data.token };
}

export async function repAttachCustomFile(fd: FormData): Promise<CustomState> {
  const c = await repContext(fd);
  if (!c) return { error: BAD_LINK };
  const id = String(fd.get("request_id") ?? "");
  if (!uuid.safeParse(id).success) return { error: BAD_LINK };
  const { data: req } = await c.admin.from("sales_custom_requests").select("id").eq("id", id).eq("rep_id", c.rep.id).maybeSingle();
  if (!req) return { error: BAD_LINK };
  const r = await attachFile(c.admin, id, String(fd.get("path") ?? ""), String(fd.get("name") ?? ""), c.rep.name);
  refresh(c.token);
  return r.ok ? { ok: true, message: "Archivo enviado." } : { error: r.error === M38 ? "Falta una actualización del sistema. Avise al administrador." : "No se pudo leer el archivo (PDF, Word .docx o texto, hasta 10 MB)." };
}

/* ---------- Página pública: resposta do cliente ---------- */

export async function clientDecideQuote(_: CustomState, fd: FormData): Promise<CustomState> {
  const { adminClient } = await import("@/lib/supabase/admin");
  const { versionByToken, hashShare } = await import("@/lib/proposal-server");
  const admin = adminClient();
  const pt = fd.get("lang") === "pt";
  const t = (es: string, ptx: string) => (pt ? ptx : es);
  const token = String(fd.get("token") ?? "");
  const v = await versionByToken(token);
  if (!admin || !v || v.deleted) return { error: t("El enlace no es válido.", "O link não é válido.") };
  if (v.expired) return { error: t("Esta propuesta venció. Pida una nueva a Araújo Tech Sistemas.", "Esta proposta venceu. Peça uma nova à Araújo Tech Sistemas.") };
  if (v.version !== v.latest) return { error: t("Hay una versión más nueva de esta propuesta. Pida el enlace actualizado.", "Existe uma versão mais nova desta proposta. Peça o link atualizado.") };
  if (v.decision) return { error: t("Esta propuesta ya fue respondida.", "Esta proposta já foi respondida.") };
  const decision = ["approved", "rejected", "changes"].includes(String(fd.get("decision"))) ? String(fd.get("decision")) : "approved";
  const name = String(fd.get("client_name") ?? "").trim().slice(0, 120);
  const doc = String(fd.get("client_doc") ?? "").trim().slice(0, 40);
  const comment = opt(fd, "client_comment", 2000);
  if (decision === "approved") {
    if (name.length < 3) return { error: t("Escriba su nombre completo para aprobar.", "Escreva seu nome completo para aprovar.") };
    if (doc.replace(/\D/g, "").length < 5) return { error: t("Escriba su número de documento (CI o RUC).", "Escreva o número do seu documento.") };
    if (fd.get("accept") !== "on") return { error: t("Marque que leyó y acepta las condiciones.", "Marque que leu e aceita as condições.") };
  }
  if (decision === "changes" && (!comment || comment.length < 5)) return { error: t("Cuéntenos qué le gustaría cambiar.", "Conte o que gostaria de mudar.") };
  const { headers } = await import("next/headers");
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim();
  const now = new Date().toISOString();
  const role = opt(fd, "client_role", 80);
  const email = opt(fd, "client_email", 160);
  const { data: done, error } = await admin.from("sales_proposal_versions").update({
    decision, decided_at: now, decided_name: name || null, decided_doc: doc || null, decided_role: role, decided_email: email,
    decided_comment: comment, decided_ip_hash: ip ? hashShare(`ip:${ip}`).slice(0, 32) : null, decided_agent: (h.get("user-agent") ?? "").slice(0, 300) || null,
  }).eq("id", v.id).is("decision", null).select("id").maybeSingle();
  if (error || !done) return { error: t("No se pudo guardar. Intente de nuevo.", "Não foi possível salvar. Tente de novo.") };
  const status = decision === "approved" ? "approved" : decision === "rejected" ? "rejected" : "changes";
  await admin.from("sales_custom_requests").update({
    status, client_decision: decision, client_decided_at: now, client_name: name || null, client_comment: comment,
    client_doc: doc || null, client_role: role, client_email: email,
    ...(decision === "approved" ? { accepted_version: v.version, final_amount: v.total } : {}), updated_at: now,
  }).eq("id", v.request_id);
  const label = decision === "approved" ? "Aprovou" : decision === "rejected" ? "Recusou" : "Pediu alterações";
  await admin.from("sales_proposal_events").insert({ request_id: v.request_id, version: v.version, kind: decision, actor: name || "Cliente", detail: [label, doc ? `Doc. ${doc}` : null, comment].filter(Boolean).join(" · ").slice(0, 2000) });
  const { data: r } = await admin.from("sales_custom_requests").select("deal_id, proposal_no, created_at").eq("id", v.request_id).maybeSingle();
  if (r?.deal_id) await admin.from("sales_deal_log").insert({ deal_id: r.deal_id, actor: "admin", actor_name: name || "Cliente", detail: `Cliente: ${label.toLowerCase()} a proposta ${proposalCode(r.proposal_no, r.created_at)} v${v.version}${comment ? ` · ${comment}` : ""}`.slice(0, 2000) });
  revalidatePath(`/propuesta/${token}`);
  refresh();
  return { ok: true };
}
