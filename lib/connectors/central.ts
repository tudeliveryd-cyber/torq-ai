import "server-only";
import { createHash, createSign } from "node:crypto";
import type { Connector, FoundClient } from "./types";

/*
 * Conector da Central Araújo Tech (Firebase / Firestore, projeto dos catálogos).
 * Lê a coleção `billing` (clientes de Vitrix, Guía, Agenda, Caixa, Púlpito, Igrejas) e os planos em `platform/config`.
 * Usa uma conta de serviço do Firebase guardada na Vercel em FIREBASE_SERVICE_ACCOUNT (o JSON, ou o JSON em base64).
 * Só leitura nesta etapa.
 */

const SYS_TO_CONNECTOR: Record<string, Connector> = { catalogo: "vitrix", guia: "guia", agenda: "agenda", caja: "caixa", pulpito: "pulpito", iglesia: "igreja", otro: "outro" };

export interface ServiceAccount { project_id: string; client_email: string; private_key: string }
/** "ok", "missing" (não está na Vercel) ou "invalid" (está, mas o texto não é a chave inteira). */
export function serviceAccountState(): "ok" | "missing" | "invalid" {
  if (!(process.env.FIREBASE_SERVICE_ACCOUNT ?? "").trim()) return "missing";
  return serviceAccount() ? "ok" : "invalid";
}
export function serviceAccount(): ServiceAccount | null {
  const raw = (process.env.FIREBASE_SERVICE_ACCOUNT ?? "").trim();
  if (!raw) return null;
  try {
    const json = raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
    const sa = JSON.parse(json) as ServiceAccount;
    if (!sa.project_id || !sa.client_email || !sa.private_key) return null;
    return sa;
  } catch {
    return null;
  }
}

const b64url = (v: string | Buffer) => Buffer.from(v).toString("base64url");
const cachedBy = new Map<string, { token: string; exp: number }>();
/** Token da conta de serviço (Firestore por padrão; "cloud-platform" para criar o login do Vitrix). */
/** Endereço das APIs do Google; nos testes automáticos aponta para um simulador (CENTRAL_API_BASE). */
export function gapi(url: string) {
  const b = process.env.CENTRAL_API_BASE;
  return b && process.env.CENTRAL_API_TEST === "1" ? url.replace(/^https:\/\/([a-z0-9]+)\.googleapis\.com/, `${b}/$1`) : url;
}
export async function accessToken(sa: ServiceAccount, scope = "https://www.googleapis.com/auth/datastore") {
  const cached = cachedBy.get(scope);
  if (cached && cached.exp > Date.now() + 60_000) return cached.token;
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const body = b64url(JSON.stringify({ iss: sa.client_email, scope, aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const sig = createSign("RSA-SHA256").update(`${head}.${body}`).sign(sa.private_key.replace(/\\n/g, "\n"));
  const res = await fetch(gapi("https://oauth2.googleapis.com/token"), {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${body}.${b64url(sig)}` }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Firebase recusou a chave (${res.status})`);
  const j = (await res.json()) as { access_token: string; expires_in: number };
  cachedBy.set(scope, { token: j.access_token, exp: Date.now() + j.expires_in * 1000 });
  return j.access_token;
}

/** Valor tipado do Firestore → valor JS comum. */
export type FsValue = Record<string, unknown>;
export function fromFs(v: FsValue | undefined): unknown {
  if (!v) return null;
  if ("stringValue" in v) return v.stringValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return Number(v.doubleValue);
  if ("booleanValue" in v) return v.booleanValue;
  if ("timestampValue" in v) return v.timestampValue;
  if ("nullValue" in v) return null;
  if ("arrayValue" in v) return (((v.arrayValue as { values?: FsValue[] }).values) ?? []).map(fromFs);
  if ("mapValue" in v) return fromFields(((v.mapValue as { fields?: Record<string, FsValue> }).fields) ?? {});
  return null;
}
export const fromFields = (f: Record<string, FsValue>) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, fromFs(v)]));

async function fsGet(sa: ServiceAccount, token: string, path: string) {
  const res = await fetch(gapi(`https://firestore.googleapis.com/v1/projects/${sa.project_id}/databases/(default)/documents/${path}`), { headers: { authorization: `Bearer ${token}` }, cache: "no-store" });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Firebase respondeu ${res.status}`);
  return res.json() as Promise<{ name?: string; fields?: Record<string, FsValue>; documents?: { name: string; fields?: Record<string, FsValue> }[]; nextPageToken?: string }>;
}

interface Plan { id?: string; n?: string; price?: number; per?: string; sys?: string }
interface BillingDoc { id: string; sys?: string; name?: string; plan?: string; contact?: string; wa?: string; city?: string; created?: string; due?: string; status?: string; lockPrice?: number; ex?: boolean; trial?: number; lic?: string }

/** Converte um cliente da Central (sem nunca levar usuário ou senha). Exportado para teste. */
export function mapCentral(d: BillingDoc, plans: Plan[]): FoundClient | null {
  if (!d.id || d.ex || !d.name) return null;
  const connector = SYS_TO_CONNECTOR[d.sys || "catalogo"] ?? "outro";
  const p = plans.find((x) => x.id === d.plan);
  const monthly = Number(d.lockPrice) > 0 ? Number(d.lockPrice) : p ? (p.per === "ano" ? Math.round((Number(p.price) || 0) / 12) : Number(p.price) || 0) : 0;
  return {
    connector, externalId: String(d.id).slice(0, 160), name: String(d.name).slice(0, 160),
    plan: p?.n ? String(p.n).slice(0, 120) : d.plan ? String(d.plan).slice(0, 120) : null,
    amount: monthly > 0 ? Math.round(monthly) : null,
    registeredAt: d.created && !Number.isNaN(Date.parse(d.created)) ? new Date(d.created).toISOString() : null,
    nextDue: /^\d{4}-\d{2}-\d{2}$/.test(String(d.due ?? "")) ? String(d.due) : null,
    contactName: d.contact ? String(d.contact).slice(0, 120) : null,
    phone: d.wa ? String(d.wa).replace(/[^\d+ ]/g, "").slice(0, 30) || null : null,
    city: d.city ? String(d.city).slice(0, 80) : null,
    suspended: d.status === "suspenso",
    trial: Number(d.trial) > 0,
    // Púlpito/Igrejas ligado à conta do app: a licença da conta fica guardada no cliente
    ...((connector === "pulpito" || connector === "igreja") && /^mp-[0-9a-f]{24}$/.test(String(d.lic ?? "")) ? { linkRef: String(d.lic) } : {}),
  };
}

type GdirEntry = { id?: string; n?: string; pr?: boolean; rc?: boolean; po?: boolean; td?: boolean; tel?: string; wa?: string; cmAt?: string };
const normN = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** Id no Painel de uma ficha paga da Guía que não tem cadastro de cobrança na Central (feita pelo Registro rápido). */
export const GDIR_PREFIX = "gdir-";

/**
 * Fichas pagas da Guía (Presença, Recomendado, Capa) feitas pelo Registro rápido, que não criam cadastro
 * de cobrança na Central. Sem as que já têm cadastro (mesmo nome). Exportado para teste.
 */
export function mapGdirPaid(dir: GdirEntry[], plans: Plan[], billingNames: string[]): FoundClient[] {
  const have = new Set(billingNames.map(normN));
  const gp = plans.filter((p) => p.sys === "guia");
  const priceOf = (re: RegExp) => Number(gp.find((p) => re.test(normN(String(p.n ?? ""))))?.price) || 0;
  const out: FoundClient[] = [];
  for (const e of dir) {
    if (!e || !e.pr || !e.id || !e.n || have.has(normN(String(e.n)))) continue;
    const [plan, re] = e.po ? ["Capa", /portad|capa/] : e.rc ? ["Recomendado", /recom/] : ["Presença", /presen/];
    const price = priceOf(re as RegExp);
    out.push({
      connector: "guia", externalId: `${GDIR_PREFIX}${String(e.id).slice(0, 60)}`, name: String(e.n).slice(0, 160), plan: plan as string,
      amount: price > 0 ? price : null, registeredAt: e.cmAt && !Number.isNaN(Date.parse(e.cmAt)) ? new Date(e.cmAt).toISOString() : null, nextDue: null,
      contactName: null, phone: String(e.wa || e.tel || "").replace(/[^\d+ ]/g, "").slice(0, 30) || null, city: null, suspended: false, linkRef: String(e.id),
    });
  }
  return out;
}

export async function listCentralClients(): Promise<FoundClient[]> {
  const sa = serviceAccount();
  if (!sa) throw new Error("Falta a chave do Firebase (FIREBASE_SERVICE_ACCOUNT) na Vercel");
  const token = await accessToken(sa);
  const cfg = await fsGet(sa, token, "platform/config");
  const plans = ((cfg?.fields ? fromFields(cfg.fields).plans : null) as Plan[] | null) ?? [];
  const out: FoundClient[] = [];
  let page: string | undefined;
  for (let i = 0; i < 20; i++) {
    const r = await fsGet(sa, token, `billing?pageSize=300${page ? `&pageToken=${encodeURIComponent(page)}` : ""}`);
    for (const doc of r?.documents ?? []) {
      const id = doc.name.split("/").pop()!;
      const c = mapCentral({ ...(fromFields(doc.fields ?? {}) as Omit<BillingDoc, "id">), id }, plans);
      if (c) out.push(c);
    }
    page = r?.nextPageToken;
    if (!page) break;
  }
  // Fichas pagas da Guía sem cadastro de cobrança (Registro rápido)
  const site = await fsGet(sa, token, "platform/sitio?mask.fieldPaths=gdir");
  const dir = ((site?.fields ? fromFields(site.fields).gdir : null) as GdirEntry[] | null) ?? [];
  out.push(...mapGdirPaid(dir, plans, out.filter((c) => c.connector === "guia").map((c) => c.name)));
  return out;
}

/* ---------- Etapa 3: bloquear e liberar na Central ---------- */

const FS_BASE = "https://firestore.googleapis.com/v1";
type Raw = { fields?: Record<string, FsValue>; updateTime?: string };
const str = (v: string): FsValue => ({ stringValue: v });

export async function fsRaw(sa: ServiceAccount, token: string, path: string, init?: { method?: string; body?: unknown; mask?: string[]; readMask?: string[]; mustNotExist?: boolean; updateTime?: string }) {
  const q = new URLSearchParams();
  if (init?.mustNotExist) q.append("currentDocument.exists", "false");
  // só grava se o documento não mudou desde a leitura (outra pessoa salvando a Guía ao mesmo tempo)
  if (init?.updateTime) q.append("currentDocument.updateTime", init.updateTime);
  for (const f of init?.mask ?? []) q.append("updateMask.fieldPaths", f);
  for (const f of init?.readMask ?? []) q.append("mask.fieldPaths", f);
  const res = await fetch(gapi(`${FS_BASE}/projects/${sa.project_id}/databases/(default)/documents/${path}${q.size ? `?${q}` : ""}`), {
    method: init?.method ?? "GET",
    headers: { authorization: `Bearer ${token}`, ...(init?.body ? { "content-type": "application/json" } : {}) },
    body: init?.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  if (res.status === 404 && (init?.method ?? "GET") === "GET") return null;
  if (!res.ok) throw Object.assign(new Error(`Firebase respondeu ${res.status}`), { status: res.status });
  return (await res.json()) as Raw;
}

/**
 * Licença do Meu Púlpito (e do plano para igrejas) ligada à conta do cliente: "mp-" + SHA-256 do e-mail em minúsculas
 * (24 primeiros caracteres). O app do Púlpito calcula o mesmo depois do login (app/licenca.js) e mostra a tela de suspenso.
 * O e-mail não vai para a licença (que é pública); só o hash.
 */
export function pulpitoLicKey(email: string) {
  const e = String(email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return null;
  return `mp-${createHash("sha256").update(e).digest("hex").slice(0, 24)}`;
}

/**
 * Liga um cliente do Púlpito/Igrejas que já existe na Central à conta dele no app: grava o campo lic no cadastro e cria a
 * licença nova com a situação atual (suspensa, se o cliente está suspenso). Recusa se essa conta já está ligada a outro cliente.
 */
export async function linkPulpitoAccount(externalId: string, email: string): Promise<{ key: string }> {
  const key = pulpitoLicKey(email);
  if (!key) throw new Error("E-mail inválido");
  const sa = serviceAccount();
  if (!sa) throw new Error("Falta a chave do Firebase na Vercel");
  if (!/^[A-Za-z0-9_-]{1,160}$/.test(externalId)) throw new Error("Id do cliente na Central inválido");
  const token = await accessToken(sa);
  const doc = await fsRaw(sa, token, `billing/${externalId}`);
  if (!doc) throw new Error("Cliente não encontrado na Central");
  const d = fromFields(doc.fields ?? {}) as { sys?: string; name?: string; lic?: string; status?: string };
  if (d.sys !== "pulpito" && d.sys !== "iglesia") throw new Error("Esse cliente não é do Meu Púlpito nem do sistema para igrejas");
  const cur = await fsRaw(sa, token, `licencias/${key}`, { readMask: ["name"] });
  const curName = String((cur?.fields?.name as { stringValue?: string } | undefined)?.stringValue ?? "");
  if (cur && d.lic !== key && curName && normName(curName) !== normName(String(d.name ?? ""))) throw new Error(`Essa conta já está ligada a outro cliente (${curName})`);
  const now = new Date().toISOString();
  await fsRaw(sa, token, `licencias/${key}`, {
    method: "PATCH", mask: ["status", "name", "sys", "updated"],
    body: { fields: { status: str(d.status === "suspenso" ? "suspenso" : "activo"), name: str(String(d.name ?? "")), sys: str(d.sys), updated: str(now) } },
  });
  await fsRaw(sa, token, `billing/${externalId}`, { method: "PATCH", mask: ["lic", "stAt"], body: { fields: { lic: str(key), stAt: str(now) } } });
  return { key };
}

/** Mesmo nome de licença que a Central usa (campo lic, ou o nome sem acentos). */
export function licKeyOf(d: { id: string; lic?: string; name?: string }) {
  return d.lic || String(d.name || d.id).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || d.id;
}
const normName = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * Suspende ou reativa um cliente da Central, do mesmo jeito que o botão Suspender da Central:
 * status no cadastro (billing), licença do sistema (Agenda, Caixa, Púlpito, Igrejas, Guía) e o catálogo (Vitrix).
 * Na Guía, a ficha do negócio some (on: false) e volta ao liberar — só se foi o Comercial que tirou.
 * Marca stSrc/stAt (e cmOff/cmAt na Guía) para a Central não desfazer.
 */
export async function setCentralBlocked(externalId: string, blocked: boolean, linkRef: string | null): Promise<{ linkRef: string | null }> {
  const sa = serviceAccount();
  if (!sa) throw new Error("Falta a chave do Firebase na Vercel");
  if (!/^[A-Za-z0-9_-]{1,160}$/.test(externalId)) throw new Error("Id do cliente na Central inválido");
  const token = await accessToken(sa);
  const doc = await fsRaw(sa, token, `billing/${externalId}`);
  if (!doc) throw new Error("Cliente não encontrado na Central");
  const d = fromFields(doc.fields ?? {}) as { sys?: string; name?: string; lic?: string };
  const sys = d.sys || "catalogo";
  const now = new Date().toISOString();
  await fsRaw(sa, token, `billing/${externalId}`, {
    method: "PATCH", mask: ["status", "stSrc", "stAt"],
    body: { fields: { status: str(blocked ? "suspenso" : "ativo"), stSrc: str("comercial"), stAt: str(now) } },
  });
  if (sys === "catalogo") {
    const shop = await fsRaw(sa, token, `shops/${externalId}`, { readMask: ["status"] });
    if (shop) await fsRaw(sa, token, `shops/${externalId}`, { method: "PATCH", mask: ["status"], body: { fields: { status: str(blocked ? "suspenso" : "ativo") } } });
  } else {
    const key = licKeyOf({ id: externalId, lic: d.lic, name: d.name });
    await fsRaw(sa, token, `licencias/${key}`, {
      method: "PATCH", mask: ["status", "updated", "name", "sys"],
      body: { fields: { status: str(blocked ? "suspenso" : "activo"), updated: str(now), name: str(String(d.name ?? "")), sys: str(sys) } },
    });
  }
  let ref = linkRef;
  if (sys === "guia") ref = await setGuiaListing(sa, token, String(d.name ?? ""), blocked, linkRef, now);
  return { linkRef: ref };
}

/** Ficha paga da Guía sem cadastro de cobrança: bloquear = a ficha some da Guía; liberar = volta. */
export async function setGuiaOnlyBlocked(linkRef: string | null, name: string, blocked: boolean): Promise<{ linkRef: string | null }> {
  const sa = serviceAccount();
  if (!sa) throw new Error("Falta a chave do Firebase na Vercel");
  const token = await accessToken(sa);
  return { linkRef: await setGuiaListing(sa, token, name, blocked, linkRef, new Date().toISOString()) };
}

/** Tira (ou devolve) a ficha do negócio da Guía. Acha a ficha pelo id guardado ou pelo nome. Exportado para teste. */
export async function setGuiaListing(sa: ServiceAccount, token: string, name: string, blocked: boolean, linkRef: string | null, now: string): Promise<string> {
  for (let tries = 0; ; tries++) {
    const site = await fsRaw(sa, token, "platform/sitio", { readMask: ["gdir", "gads"] });
    const list = ((site?.fields?.gdir as { arrayValue?: { values?: { mapValue?: Raw }[] } } | undefined)?.arrayValue?.values) ?? [];
    const ads = ((site?.fields?.gads as { arrayValue?: { values?: { mapValue?: Raw }[] } } | undefined)?.arrayValue?.values) ?? [];
    const sv = (e: { mapValue?: Raw }, k: string) => String((e.mapValue?.fields?.[k] as { stringValue?: string } | undefined)?.stringValue ?? "");
    const bv = (e: { mapValue?: Raw }, k: string) => (e.mapValue?.fields?.[k] as { booleanValue?: boolean } | undefined)?.booleanValue;
    let idx = linkRef ? list.findIndex((e) => sv(e, "id") === linkRef) : -1;
    if (idx < 0) {
      const hits = list.map((e, i) => [i, e] as const).filter(([, e]) => normName(sv(e, "n")) === normName(name));
      if (hits.length !== 1) throw new Error(hits.length ? "Achei mais de uma ficha com esse nome na Guía" : "Não achei a ficha desse negócio na Guía (o nome precisa ser igual)");
      idx = hits[0][0];
    }
    const entryId = sv(list[idx], "id");
    const entryName = sv(list[idx], "n") || name;
    let changed = false;
    const f = (list[idx].mapValue ??= {}).fields ??= {};
    if (blocked) {
      // já estava fora por outro motivo: a ficha não mexe (o banner ainda sai)
      if (!(bv(list[idx], "on") === false && !bv(list[idx], "cmOff"))) { f.on = { booleanValue: false }; f.cmOff = { booleanValue: true }; f.cmAt = str(now); changed = true; }
    } else if (bv(list[idx], "cmOff")) {
      f.on = { booleanValue: true }; f.cmOff = { booleanValue: false }; f.cmAt = str(now); changed = true;
    }
    // Banners da Capa (slider) do mesmo negócio: saem junto e voltam ao liberar (só os que o Comercial tirou)
    for (const a of ads) {
      if (!adOfBusiness({ t: sv(a, "t"), s: sv(a, "s"), u: sv(a, "u") }, entryName, entryId)) continue;
      const af = (a.mapValue ??= {}).fields ??= {};
      if (blocked && bv(a, "on") !== false) { af.on = { booleanValue: false }; af.cmOff = { booleanValue: true }; af.cmAt = str(now); changed = true; }
      else if (!blocked && bv(a, "cmOff")) { af.on = { booleanValue: true }; af.cmOff = { booleanValue: false }; af.cmAt = str(now); changed = true; }
    }
    if (!changed) return entryId;
    try {
      await fsRaw(sa, token, "platform/sitio", { method: "PATCH", mask: ["gdir", "gads"], updateTime: site?.updateTime, body: { fields: { gdir: { arrayValue: { values: list } }, gads: { arrayValue: { values: ads } } } } });
      return entryId;
    } catch (e) {
      const st = (e as { status?: number }).status;
      if ((st !== 400 && st !== 409 && st !== 412) || tries >= 2) throw e;
    }
  }
}

/** Banner da Capa que é deste negócio: título com o nome, ou link para a ficha (id) ou para a página da bio. Exportado para teste. */
export function adOfBusiness(a: { t: string; s?: string; u: string }, name: string, entryId: string) {
  const n = normName(name);
  if (!n) return false;
  const t = normName(a.t);
  if (t && (t === n || (n.length >= 4 && ` ${t} `.includes(` ${n} `)))) return true;
  const u = String(a.u || "").toLowerCase();
  const slug = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return !!u && ((entryId.length >= 4 && u.includes(entryId.toLowerCase())) || (slug.length >= 3 && new RegExp(`/l/${slug}(-[a-z0-9]{1,5})?([/?#]|$)`).test(u)));
}
