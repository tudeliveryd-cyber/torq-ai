import "server-only";
import { randomInt, randomBytes } from "node:crypto";
import { accessToken, fromFields, fsRaw, licKeyOf, serviceAccount, type FsValue, type ServiceAccount } from "./central";
import modelos from "./vitrix-modelos.json";

/*
 * Cria o cliente direto na Central Araújo Tech (Firestore), do mesmo jeito que os botões
 * "Nueva tienda" (Vitrix) e "Nuevo cliente" (Guía, Agenda, Caixa, Púlpito, Igrejas) da Central:
 * - billing/{id}: o cadastro do cliente (plano, vencimento, valor);
 * - licencias/{chave}: a licença dos sistemas que não são o Vitrix;
 * - Guía: a ficha do negócio entra na Guía (platform/sitio → gdir);
 * - Vitrix: o catálogo pronto do ramo (shops/{id}), o login do dono (Firebase Auth) e shopUsers/{uid}.
 * Os modelos de catálogo em vitrix-modelos.json saem da função makeCfg da Central
 * (gerados abrindo admin/index.html do repositório araujotech e chamando makeCfg para cada ramo).
 */

export type CentralSys = "catalogo" | "guia" | "agenda" | "caja" | "pulpito" | "iglesia";
export const CENTRAL_SYS_LIST: CentralSys[] = ["catalogo", "guia", "agenda", "caja", "pulpito", "iglesia"];
export const VITRIX_RAMOS = (modelos.ramos as { id: string; n: { pt: string; es: string } }[]).map((r) => ({ id: r.id, name: r.n.pt }));

export interface NewCentralClient {
  sys: CentralSys; name: string; contact: string | null; phone: string | null; city: string | null;
  amount: number; firstDue: string; today: string; ramo?: string | null; guiaCat?: string | null;
}
export interface CentralCreated {
  externalId: string; linkRef: string | null; planName: string | null;
  vitrix?: { login: string; password: string; catalog: string; panel: string };
}

const SUB_RES = ["www", "fogaomineiro", "barberialoli", "admin", "mail", "webmail", "cpanel", "whm", "ftp", "webdisk", "autodiscover", "cpcalendars", "cpcontacts", "meupulpito", "api", "app", "sitio", "painel", "demo", "guia", "kontiva", "kontivamaster", "erp"];
const AG_F = ["proLogin", "commissions", "reports", "loyalty", "promos", "shop"];
const USER_DOMAIN = "araujotechsistemas.com";

/** Valor JS → valor tipado do Firestore. */
export function toFs(v: unknown): FsValue {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === "string") return { stringValue: v };
  if (typeof v === "boolean") return { booleanValue: v };
  if (typeof v === "number") return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (Array.isArray(v)) return { arrayValue: v.length ? { values: v.map(toFs) } : {} };
  if (typeof v === "object") return { mapValue: { fields: toFields(v as Record<string, unknown>) } };
  return { nullValue: null };
}
export const toFields = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => [k, toFs(v)]));

export const slugify = (x: string) => String(x).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
/** Senha provisória no formato da Central (XXXX-XXXX): no primeiro acesso o dono troca. */
export function tmpPass() {
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 8; i++) { s += A[randomInt(A.length)]; if (i === 3) s += "-"; }
  return s;
}
const guId = () => randomBytes(6).toString("base64url").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 7).padEnd(7, "0");
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);
const rnorm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

interface Plan { id: string; n?: string; price?: number; per?: string; sys?: string; max?: number; off?: string[]; usd?: number; key?: string; pros?: number }
function agLic(p: Plan) {
  if ((p.sys || "catalogo") !== "agenda") return {};
  const n = String(p.n || "").toLowerCase();
  const plan = p.key && ["esencial", "crecimiento", "premium"].includes(p.key) ? p.key : /esenc|b[aá]sic/.test(n) ? "esencial" : /crec|inter|prof/.test(n) ? "crecimiento" : "premium";
  const feats = Object.fromEntries(AG_F.map((f) => [f, !(p.off || []).includes(f)]));
  return { plan, pros: Number(p.pros) > 0 ? Number(p.pros) : 0, feats };
}

/** Catálogo inicial do ramo, como o makeCfg + "Nueva tienda" da Central. Exportado para teste. */
export function vitrixCfg(ramo: string, name: string, wa: string, city: string | null) {
  const cfgs = modelos.cfgs as Record<string, unknown>;
  const base = cfgs[ramo] ?? cfgs.otro ?? cfgs.restaurante;
  const esc = (v: string) => JSON.stringify(v).slice(1, -1);
  const cfg = JSON.parse(JSON.stringify(base).replaceAll("__NAME__", esc(name)).replaceAll("__WA__", esc(wa))) as { store: Record<string, unknown> };
  const c = (city || "").trim() || "Santa Rita";
  const kc = (modelos.cities as { n: string; d: string; lat: number; lng: number }[]).find((x) => rnorm(x.n) === rnorm(c));
  cfg.store.address = kc ? `${kc.n}, ${kc.d}` : c;
  cfg.store.lat = kc ? kc.lat : null;
  cfg.store.lng = kc ? kc.lng : null;
  cfg.store.bairros = kc && kc.n === "Santa Rita" ? (modelos.bairros as { name: string }[]).map((b) => ({ name: b.name, fee: null })) : [];
  return cfg;
}

async function listIds(sa: ServiceAccount, token: string, col: string) {
  const ids: string[] = [];
  const names: Record<string, string> = {};
  let page: string | undefined;
  for (let i = 0; i < 30; i++) {
    const q = new URLSearchParams({ pageSize: "300", "mask.fieldPaths": "name" });
    if (page) q.set("pageToken", page);
    const res = await fetch(`https://firestore.googleapis.com/v1/projects/${sa.project_id}/databases/(default)/documents/${col}?${q}`, { headers: { authorization: `Bearer ${token}` }, cache: "no-store" });
    if (!res.ok) throw new Error(`Firebase respondeu ${res.status}`);
    const j = (await res.json()) as { documents?: { name: string; fields?: Record<string, FsValue> }[]; nextPageToken?: string };
    for (const d of j.documents ?? []) {
      const id = d.name.split("/").pop()!;
      ids.push(id);
      names[id] = String((fromFields(d.fields ?? {}) as { name?: string }).name ?? "");
    }
    page = j.nextPageToken;
    if (!page) break;
  }
  return { ids, names };
}

/** Cria o login do dono do catálogo (Firebase Auth), pela conta de serviço. */
async function createAuthUser(sa: ServiceAccount, email: string, password: string) {
  const token = await accessToken(sa, "https://www.googleapis.com/auth/cloud-platform");
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${sa.project_id}/accounts`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ email, password, emailVerified: false }),
    cache: "no-store",
  });
  const j = (await res.json().catch(() => ({}))) as { localId?: string; error?: { message?: string } };
  if (!res.ok || !j.localId) {
    const m = j.error?.message ?? String(res.status);
    throw new Error(m.includes("EMAIL_EXISTS") ? "Esse usuário já existe no Vitrix" : `Não deu para criar o login do Vitrix (${m})`);
  }
  return j.localId;
}

/**
 * Cria o cliente na Central. Lança erro com mensagem em português quando algo falha
 * (antes de gravar qualquer coisa, sempre que possível).
 */
export async function createCentralClient(a: NewCentralClient): Promise<CentralCreated> {
  const sa = serviceAccount();
  if (!sa) throw new Error("Falta a chave do Firebase (FIREBASE_SERVICE_ACCOUNT) na Vercel");
  if (!CENTRAL_SYS_LIST.includes(a.sys)) throw new Error("Sistema inválido");
  const name = a.name.trim().slice(0, 160);
  if (name.length < 2) throw new Error("Informe o nome do cliente");
  const token = await accessToken(sa);

  const cfgDoc = await fsRaw(sa, token, "platform/config", { readMask: ["plans"] });
  const plans = (((cfgDoc?.fields ? fromFields(cfgDoc.fields).plans : null) as Plan[] | null) ?? []).filter((p) => p && p.id);
  const plan = plans.find((p) => (p.sys || "catalogo") === a.sys);
  if (!plan) throw new Error("A Central não tem nenhum plano desse sistema. Crie um plano lá primeiro.");

  const now = new Date().toISOString();
  const trial = Math.max(0, Math.min(120, daysBetween(a.today, a.firstDue)));
  const lockPrice = a.amount > 0 ? Math.round(a.amount) : undefined;
  const billing = await listIds(sa, token, "billing");
  const used = new Set(billing.ids);
  const phone = (a.phone ?? "").replace(/\D/g, "");
  const wa = phone.startsWith("0") ? `595${phone.slice(1)}` : phone;

  if (a.sys === "catalogo") {
    const licUsed = new Set(billing.ids.map((id) => licKeyOf({ id, name: billing.names[id] })));
    const isUsed = (v: string) => used.has(v) || licUsed.has(v) || SUB_RES.includes(v);
    const base = slugify(name).replace(/-/g, "").slice(0, 40) || "loja";
    let id = base;
    for (let k = 2; isUsed(id); k++) id = `${base}${k}`;
    const ramo = (modelos.ramos as { id: string; n: { pt: string; es: string } }[]).find((r) => r.id === a.ramo) ?? (modelos.ramos as { id: string; n: { pt: string; es: string } }[]).find((r) => r.id === "otro")!;
    const user = id.replace(/-/g, "").slice(0, 14);
    const pass = tmpPass();
    const email = `${user}@${USER_DOMAIN}`;
    const cfg = vitrixCfg(ramo.id, name, wa, a.city);
    // 1) login do dono (se falhar, nada foi gravado)
    const uid = await createAuthUser(sa, email, pass);
    // 2) catálogo, dono e cadastro
    await fsRaw(sa, token, `shops/${id}`, {
      method: "PATCH", mustNotExist: true,
      body: { fields: toFields({
        cfg: JSON.stringify(cfg), feePending: false, mediaCount: 0, name, ramo: ramo.id, updated: now, status: "ativo",
        lim: { max: Number(plan.max) || 0, off: Array.isArray(plan.off) ? plan.off : [], plan: plan.n || "", td: false, due: a.firstDue, trial, pu: lockPrice ? 0 : Number(plan.usd) || 0, pg: lockPrice ?? (Number(plan.price) || 0) },
      }) },
    });
    await fsRaw(sa, token, `shopUsers/${uid}`, { method: "PATCH", body: { fields: toFields({ shop: id, email, role: "dono", mc: true }) } });
    await fsRaw(sa, token, `billing/${id}`, {
      method: "PATCH", mustNotExist: true,
      body: { fields: toFields({
        ...(lockPrice ? { lockPrice } : {}), name, ramo: ramo.id, seg: ramo.n, user, pass, created: now, plan: plan.id, due: a.firstDue, status: "ativo",
        ...(trial ? { trial } : {}), domain: "", wa, city: (a.city ?? "").trim(), pays: [], cmNew: true, stSrc: "comercial", stAt: now,
      }) },
    });
    return { externalId: id, linkRef: null, planName: plan.n ?? null, vitrix: { login: user, password: pass, catalog: `https://${id}.araujotechsistemas.com/`, panel: `https://araujotechsistemas.com/painel/?loja=${encodeURIComponent(id)}` } };
  }

  // Guía, Agenda, Caixa, Púlpito, Igrejas
  const base = `${a.sys}-${slugify(name) || "cliente"}`;
  let id = base;
  for (let k = 2; used.has(id); k++) id = `${base}-${k}`;
  // licença com nome livre (a Central usa o campo lic, se houver)
  const licBase = slugify(name) || id;
  let lic = licBase;
  for (let k = 2; k < 50 && (await fsRaw(sa, token, `licencias/${lic}`, { readMask: ["status"] })); k++) lic = `${licBase}-${k}`;
  let linkRef: string | null = null;
  if (a.sys === "guia") {
    const site = await fsRaw(sa, token, "platform/sitio", { readMask: ["gdir"] });
    const list = (((site?.fields?.gdir as { arrayValue?: { values?: FsValue[] } } | undefined)?.arrayValue?.values) ?? []);
    linkRef = guId();
    const entry = { id: linkRef, n: name, g: a.guiaCat && /^[a-z][a-z0-9]{0,15}$/.test(a.guiaCat) ? a.guiaCat : "serv", sub: "", d: "", tel: (a.phone ?? "").trim(), wa, a: "", map: "", hrs: "", ig: "", lg: "", td: false, on: true, cmAt: now };
    await fsRaw(sa, token, "platform/sitio", { method: "PATCH", mask: ["gdir"], body: { fields: { gdir: { arrayValue: { values: [...list, toFs(entry)] } } } } });
  }
  await fsRaw(sa, token, `billing/${id}`, {
    method: "PATCH", mustNotExist: true,
    body: { fields: toFields({
      sys: a.sys, name, city: (a.city ?? "").trim(), plan: plan.id, contact: [a.contact, a.phone].filter(Boolean).join(" · ").slice(0, 120), note: "Criado pelo Painel Araújo Tech",
      created: now, due: a.firstDue, status: "ativo", ...(trial ? { trial } : {}), siteExtra: false, pays: [], ...(a.sys === "guia" ? { web: false } : {}),
      ...(lockPrice ? { lockPrice } : {}), ...(lic !== licKeyOf({ id, name }) ? { lic } : {}), cmNew: true, stSrc: "comercial", stAt: now,
    }) },
  });
  await fsRaw(sa, token, `licencias/${lic}`, { method: "PATCH", body: { fields: toFields({ status: "activo", name, sys: a.sys, updated: now, ...agLic(plan) }) } });
  return { externalId: id, linkRef, planName: plan.n ?? null };
}

const GD_G: { k: string; n: string }[] = [
  { k: "food", n: "Comida e bebidas" }, { k: "shop", n: "Lojas e moda" }, { k: "health", n: "Saúde e beleza" },
  { k: "home", n: "Casa e construção" }, { k: "car", n: "Carros, motos e náutica" }, { k: "serv", n: "Serviços e outros" },
];
/** Categorias de negócio da Guía (para escolher onde a ficha entra). Sem a chave ou sem categorias próprias, as padrão da Central. */
export async function guiaCategories(): Promise<{ k: string; n: string }[]> {
  const sa = serviceAccount();
  if (!sa) return GD_G;
  try {
    const token = await accessToken(sa);
    const site = await fsRaw(sa, token, "platform/sitio", { readMask: ["gcat"] });
    const cat = (site?.fields ? fromFields(site.fields).gcat : null) as { neg?: { k: string; n?: { es?: string; pt?: string } }[] } | null;
    const list = (cat?.neg ?? []).filter((g) => g && /^[a-z][a-z0-9]{0,15}$/.test(String(g.k))).map((g) => ({ k: g.k, n: g.n?.pt || g.n?.es || g.k }));
    return list.length ? list : GD_G;
  } catch {
    return GD_G;
  }
}
