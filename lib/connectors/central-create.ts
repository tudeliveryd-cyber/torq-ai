import "server-only";
import { randomInt, randomBytes } from "node:crypto";
import { accessToken, fromFields, fsRaw, gapi, licKeyOf, pulpitoLicKey, serviceAccount, type FsValue, type ServiceAccount } from "./central";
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

/** Ficha completa da Guía, como o "Registro rápido" (empresa com plano pago) e a ficha do painel da Guía na Central. */
export interface GuiaInput {
  d?: string; cat?: string | null; sub?: string | null; newCat?: string | null;
  tel?: string; wl?: string; ls?: string; ig?: string; a?: string; map?: string; mo?: string; hrs?: string;
  dy?: GuiaDay[] | null; mu?: string; mt?: "menu" | "cat";
  lg?: string; lgh?: string; ph?: string; phh?: string; gl?: string[];
  pk?: "pres" | "rec" | "port"; on?: boolean;
  /** Aliado Tu Delivery: selo "Aliado Tu Delivery" e Recomendado, grátis (sem plano, sem cobrança). */
  td?: boolean;
}
export type GuiaDay = { on: boolean; a: [string, string]; b: [string, string] };
/** Catálogo Vitrix como o "Nueva tienda" da Central: endereço próprio, logo, domínio e ramo livre. */
export interface VitrixInput { sub?: string; logo?: string; domain?: string; segc?: string; cats?: string; ig?: string }

export interface NewCentralClient {
  sys: CentralSys; name: string; contact: string | null; phone: string | null; city: string | null;
  amount: number; firstDue: string; today: string; ramo?: string | null; guiaCat?: string | null;
  planId?: string | null; guia?: GuiaInput | null; vitrixOpts?: VitrixInput | null;
  /** Cobrado no fechamento: sem dias grátis, já com o pagamento registrado (como o "Nueva tienda" sem trial). */
  paidNow?: number;
  /** Púlpito e Igrejas: e-mail da conta do cliente no app (a licença fica ligada a ela). */
  acct?: string | null;
}
export interface CentralCreated {
  externalId: string; linkRef: string | null; planName: string | null;
  vitrix?: { login: string; password: string; catalog: string; panel: string };
  guia?: { bio: string | null; page: string };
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
/** Hash das mídias do catálogo (hashStr da Central): o cfg guarda "m:<hash>" e a imagem fica em shops/<id>/media/p0. */
export function hashStr(x: string) {
  let h = 2166136261;
  for (let i = 0; i < x.length; i += 5) { h ^= x.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36) + x.length.toString(36);
}
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);
const rnorm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/* ---------- Guía: mesmas regras da Central (admin/index.html: qksave, guClean, qkBioS, guOffload) ---------- */
type GdirEntry = { id?: string; n?: string; ls?: string; td?: boolean; pr?: boolean; qk?: boolean; on?: boolean };
type GuiaCatItem = { k: string; n: { es: string; pt: string }; ic: string; kw: string; tabs: { k: string; n: { es: string; pt: string } }[] };
type GuiaCat = { pub?: GuiaCatItem[]; neg?: GuiaCatItem[] };
const GD_DEF: GuiaCatItem[] = [
  ["food", "Comida y bebidas", "Comida e bebidas"], ["shop", "Tiendas y moda", "Lojas e moda"], ["health", "Salud y belleza", "Saúde e beleza"],
  ["home", "Hogar y construcción", "Casa e construção"], ["car", "Autos, motos y náutica", "Carros, motos e náutica"], ["serv", "Servicios y otros", "Serviços e outros"],
].map(([k, es, pt]) => ({ k, n: { es, pt }, ic: "", kw: "", tabs: [] }));
const keyOk = (k: unknown) => /^[a-z][a-z0-9]{0,15}$/.test(String(k ?? ""));
const normN = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** Hash curto da Central para versionar imagens (guH). */
export function guH(s: string) {
  let h = 5381;
  for (let i = 0; i < s.length; i += 7) h = (((h << 5) + h + s.charCodeAt(i)) >>> 0);
  return (h >>> 0).toString(16) + (s.length % 4096).toString(16);
}
/** Plano da Guía → pacote: Presencia, Recomendado (selo + primeiro na categoria) ou Portada (+ banner na capa). */
export function guiaPk(n: string | undefined): "pres" | "rec" | "port" | null {
  const t = normN(String(n ?? ""));
  return /portad|capa/.test(t) ? "port" : /recom/.test(t) ? "rec" : /presen/.test(t) ? "pres" : null;
}
function newGuId(dir: GdirEntry[]) {
  const used = new Set(dir.map((x) => String(x.id ?? "")));
  let id = guId();
  while (used.has(id)) id = guId();
  return id;
}
/**
 * Categoria da ficha: a escolhida (e a subcategoria, se for dela) ou uma nova, criada como no "+ Nueva categoría"
 * da Central (se já existe uma com o mesmo nome, usa ela). Devolve gcat só quando precisa gravar.
 */
export function resolveGuiaCat(gcat: GuiaCat | null, want: string | null, newCat: string | null, sub?: string | null) {
  const neg = (gcat?.neg ?? []).filter((c) => c && keyOk(c.k));
  const list = neg.length ? neg : GD_DEF;
  const nc = String(newCat ?? "").trim().slice(0, 40);
  if (nc) {
    const ex = list.find((c) => normN(c.n?.es || c.n?.pt || c.k) === normN(nc) || normN(c.n?.pt || "") === normN(nc));
    if (ex) return { g: ex.k, sub: "", gcat: null as GuiaCat | null, created: false };
    let k = "";
    do k = "x" + randomBytes(4).toString("hex").replace(/[^a-z0-9]/g, "").slice(0, 6); while (list.some((c) => c.k === k));
    const item: GuiaCatItem = { k, n: { es: nc, pt: "" }, ic: "", kw: nc, tabs: [] };
    return { g: k, sub: "", gcat: { ...(gcat ?? {}), neg: [...list, item] } as GuiaCat, created: true };
  }
  const c = list.find((x) => x.k === want) ?? list.find((x) => x.k === "serv") ?? list[0];
  const s = sub && (c.tabs ?? []).some((t) => t.k === sub) ? sub : "";
  return { g: c.k, sub: s, gcat: null as GuiaCat | null, created: false };
}
const httpsOk = (u: string | undefined) => (u && /^https:\/\/[^\s"'<>]+$/i.test(u.trim()) ? u.trim() : "");
const digits = (v: string | undefined, max = 20) => String(v ?? "").replace(/[^\d+ ]/g, "").trim().slice(0, max);
const gimgOk = (v: string | undefined) => (v && /^gimg:[A-Za-z0-9_]{1,60}:[a-f0-9]{1,16}$/.test(v) ? v : "");
const dataImgOk = (v: string | undefined, max: number) => (v && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length <= max ? v : "");
const timeOk = (v: unknown) => (/^\d{2}:\d{2}$/.test(String(v ?? "")) ? String(v) : "");
/** Ficha paga da Guía no formato do gdir (igual ao que o Registro rápido grava para "Empresa con plan pago"). Exportado para teste. */
export function guiaEntry(id: string, name: string, g: GuiaInput, cat: string, sub: string, wa: string, now: string) {
  const tel = String(g.tel ?? "").trim().slice(0, 24);
  const tdig = tel.replace(/\D/g, "");
  const isWa = /^(\+?595|0)?9\d{8}$/.test(tdig);
  const waTel = isWa ? "595" + tdig.replace(/^(595|0)/, "") : wa;
  const ls = String(g.ls ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
  const dy = Array.isArray(g.dy) && g.dy.length === 7 && g.dy.some((d) => d.on && ((d.a[0] && d.a[1]) || (d.b[0] && d.b[1])))
    ? g.dy.map((d) => ({ on: !!d.on, a: [timeOk(d.a?.[0]), timeOk(d.a?.[1])], b: [timeOk(d.b?.[0]), timeOk(d.b?.[1])] }))
    : null;
  const pk = g.pk ?? "pres";
  return {
    id, n: name, g: cat, sub, d: String(g.d ?? "").trim().slice(0, 600), tel, wa: waTel,
    wl: digits(g.wl), ls: ls && /[a-z0-9]/i.test(ls) ? ls : "",
    a: String(g.a ?? "").trim().slice(0, 140), map: httpsOk(g.map), hrs: String(g.hrs ?? "").trim().slice(0, 80),
    ig: String(g.ig ?? "").trim().replace(/^@+/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/[/?#].*$/, "").replace(/[^\w.]/g, "").slice(0, 40),
    lg: dataImgOk(g.lg, 60000), lgh: gimgOk(g.lgh), ph: dataImgOk(g.ph, 120000), phh: gimgOk(g.phh),
    gl: (g.gl ?? []).map(gimgOk).filter(Boolean).slice(0, 6),
    ...(g.td ? { td: true, pr: false, qk: false, rc: false, po: false } : { td: false, pr: true, qk: false, rc: pk === "rec" || pk === "port", po: pk === "port" }),
    ci: "", mo: ["dom", "ped", "cit", "del"].includes(String(g.mo)) ? String(g.mo) : "",
    vs: "", vf: "", vd: "", tu: [], mt: g.mt === "cat" ? "cat" : "menu", mu: httpsOk(g.mu), dy,
    on: g.on !== false, cmAt: now,
  };
}
const bioSlug = (n: string) => String(n || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70) || "negocio";
/** Link da bio do Instagram (guiadesantarita.com/l/<nome>), mesma regra do qkBioS da Central. */
export function guiaBioLink(dir: GdirEntry[], id: string) {
  const seen: Record<string, 1> = {};
  const o: Record<string, string> = {};
  const v: GdirEntry[] = [];
  for (const y of dir) {
    if (!(y.td || y.pr || y.qk) || y.on === false) continue;
    let sl = bioSlug(String(y.n ?? ""));
    if (seen[sl]) sl += "-" + String(y.id ?? "").slice(0, 5).toLowerCase();
    seen[sl] = 1; o[String(y.id)] = sl; v.push(y);
  }
  for (const y of v) {
    const c = y.ls ? bioSlug(y.ls) : "";
    if (!c || c === o[String(y.id)]) continue;
    let sl = c;
    if (seen[sl]) sl += "-" + String(y.id ?? "").slice(0, 5).toLowerCase();
    if (seen[sl]) continue;
    seen[sl] = 1; o[String(y.id)] = sl;
  }
  return o[id] ? `https://guiadesantarita.com/l/${o[id]}` : null;
}
/** Guarda uma imagem grande da Guía à parte (platform/sitio/gimg/<id>), como o guOffload da Central. Devolve "gimg:<id>:<versão>". */
export async function putGuiaImage(kind: "lh" | "pc" | "gl", dataUrl: string) {
  const sa = serviceAccount();
  if (!sa) throw new Error("Falta a chave do Firebase na Vercel");
  if (!dataImgOk(dataUrl, 950000)) throw new Error("Imagem inválida ou grande demais");
  const token = await accessToken(sa);
  const h = guH(dataUrl);
  const id = `${kind}cm${randomBytes(5).toString("hex")}_${h.slice(0, 6)}`;
  await fsRaw(sa, token, `platform/sitio/gimg/${id}`, { method: "PATCH", body: { fields: toFields({ d: dataUrl, at: new Date().toISOString() }) } });
  return `gimg:${id}:${h}`;
}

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
    const res = await fetch(gapi(`https://firestore.googleapis.com/v1/projects/${sa.project_id}/databases/(default)/documents/${col}?${q}`), { headers: { authorization: `Bearer ${token}` }, cache: "no-store" });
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
  const res = await fetch(gapi(`https://identitytoolkit.googleapis.com/v1/projects/${sa.project_id}/accounts`), {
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
  const ofSys = plans.filter((p) => (p.sys || "catalogo") === a.sys);
  // Aliado Tu Delivery: só a ficha na Guía, grátis (como o "Aliado Tu Delivery" do Registro rápido), sem plano nem cobrança
  const aliado = a.sys === "guia" && !!a.guia?.td;
  const plan = aliado ? ({ id: "", n: "Aliado Tu Delivery" } as Plan) : (a.planId ? ofSys.find((p) => p.id === a.planId) : null) ?? (a.sys === "guia" && a.guia?.pk ? ofSys.find((p) => guiaPk(p.n) === a.guia!.pk) : null) ?? ofSys[0];
  if (a.planId && plan?.id !== a.planId) throw new Error("Esse plano não existe mais na Central. Recarregue a página.");
  if (!plan) throw new Error("A Central não tem nenhum plano desse sistema. Crie um plano lá primeiro.");

  const now = new Date().toISOString();
  const trial = a.paidNow ? 0 : Math.max(0, Math.min(120, daysBetween(a.today, a.firstDue)));
  const pays = a.paidNow ? [{ date: a.today, v: Math.round(a.paidNow) }] : [];
  const lockPrice = a.amount > 0 ? Math.round(a.amount) : undefined;
  const billing = await listIds(sa, token, "billing");
  const used = new Set(billing.ids);
  const phone = (a.phone ?? "").replace(/\D/g, "");
  const wa = phone.startsWith("0") ? `595${phone.slice(1)}` : phone;

  if (a.sys === "catalogo") {
    const licUsed = new Set(billing.ids.map((id) => licKeyOf({ id, name: billing.names[id] })));
    const isUsed = (v: string) => used.has(v) || licUsed.has(v) || SUB_RES.includes(v);
    const vo = a.vitrixOpts ?? {};
    const want = String(vo.sub ?? "").trim().toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 40);
    if (want && want.length < 3) throw new Error("O endereço do catálogo precisa ter pelo menos 3 letras");
    if (want && isUsed(want)) throw new Error(`O endereço ${want}.araujotechsistemas.com já está em uso. Escolha outro.`);
    const base = want || slugify(name).replace(/-/g, "").slice(0, 40) || "loja";
    let id = base;
    for (let k = 2; isUsed(id); k++) id = `${base}${k}`;
    const ramo = (modelos.ramos as { id: string; n: { pt: string; es: string } }[]).find((r) => r.id === a.ramo) ?? (modelos.ramos as { id: string; n: { pt: string; es: string } }[]).find((r) => r.id === "otro")!;
    const user = id.replace(/-/g, "").slice(0, 14);
    const pass = tmpPass();
    const email = `${user}@${USER_DOMAIN}`;
    const cfg = vitrixCfg(ramo.id, name, wa, a.city) as { store: Record<string, unknown>; cats?: unknown[]; products?: unknown[] };
    const segc = String(vo.segc ?? "").trim().slice(0, 60);
    if (ramo.id === "otro") {
      // ramo livre: categorias próprias (como o nsOwnCats da Central)
      const list = String(vo.cats ?? "").split(/[,;\n]/).map((x) => x.trim()).filter(Boolean).slice(0, 12);
      if (list.length) {
        const seen: Record<string, 1> = {};
        cfg.cats = list.map((x) => { let cid = slugify(x).slice(0, 24) || "cat"; while (seen[cid]) cid += "-2"; seen[cid] = 1; return { id: cid, n: { pt: x, es: x }, i: "tag" }; });
        cfg.products = [];
        cfg.store.slides = [];
      }
      if (segc) cfg.store.slogan = { pt: segc, es: segc };
    }
    const ig = String(vo.ig ?? "").trim().replace(/^@+/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/[/?#].*$/, "").replace(/[^\w.]/g, "").slice(0, 40);
    if (ig) cfg.store.instagram = ig;
    const logo = dataImgOk(vo.logo, 700000);
    const logoKey = logo ? `m:${hashStr(logo)}` : "";
    if (logoKey) cfg.store.logo = logoKey;
    const domain = String(vo.domain ?? "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
    if (domain && !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain)) throw new Error("Domínio inválido (ex.: minegocio.com)");
    // 1) login do dono (se falhar, nada foi gravado)
    const uid = await createAuthUser(sa, email, pass);
    // 2) catálogo, dono e cadastro
    await fsRaw(sa, token, `shops/${id}`, {
      method: "PATCH", mustNotExist: true,
      body: { fields: toFields({
        cfg: JSON.stringify(cfg), feePending: false, mediaCount: logoKey ? 1 : 0, name, ramo: ramo.id, updated: now, status: "ativo",
        lim: { max: Number(plan.max) || 0, off: Array.isArray(plan.off) ? plan.off : [], plan: plan.n || "", td: false, due: a.firstDue, trial, pu: lockPrice ? 0 : Number(plan.usd) || 0, pg: lockPrice ?? (Number(plan.price) || 0) },
      }) },
    });
    if (logoKey) await fsRaw(sa, token, `shops/${id}/media/p0`, { method: "PATCH", body: { fields: toFields({ m: { [logoKey]: logo } }) } });
    await fsRaw(sa, token, `shopUsers/${uid}`, { method: "PATCH", body: { fields: toFields({ shop: id, email, role: "dono", mc: true }) } });
    await fsRaw(sa, token, `billing/${id}`, {
      method: "PATCH", mustNotExist: true,
      body: { fields: toFields({
        ...(lockPrice ? { lockPrice } : {}), name, ramo: ramo.id, seg: ramo.id === "otro" && segc ? { pt: segc, es: segc } : ramo.n, user, pass, created: now, plan: plan.id, due: a.firstDue, status: "ativo",
        ...(trial ? { trial } : {}), domain, wa, city: (a.city ?? "").trim(), pays, cmNew: true, stSrc: "comercial", stAt: now,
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
  if (a.sys === "pulpito" || a.sys === "iglesia") {
    // Púlpito e Igrejas: a licença é a da conta do cliente no app (o app confere depois do login)
    const k = pulpitoLicKey(a.acct ?? "");
    if (!k) throw new Error("Informe o e-mail da conta do cliente no Meu Púlpito");
    if (await fsRaw(sa, token, `licencias/${k}`, { readMask: ["status"] })) throw new Error("Essa conta do Meu Púlpito já está ligada a outro cliente");
    lic = k;
  } else for (let k = 2; !aliado && k < 50 && (await fsRaw(sa, token, `licencias/${lic}`, { readMask: ["status"] })); k++) lic = `${licBase}-${k}`;
  let linkRef: string | null = null;
  let guiaOut: CentralCreated["guia"];
  if (a.sys === "guia") {
    const g = a.guia ?? {};
    const pk = g.pk ?? guiaPk(plan.n) ?? "pres";
    // Grava a ficha (e a categoria nova) só se a Guía não mudou desde a leitura; se mudou, lê de novo
    for (let tries = 0; ; tries++) {
      const site = await fsRaw(sa, token, "platform/sitio", { readMask: ["gdir", "gcat"] });
      const list = (((site?.fields?.gdir as { arrayValue?: { values?: FsValue[] } } | undefined)?.arrayValue?.values) ?? []);
      const dir = list.map((v) => fromFields((v as { mapValue?: { fields?: Record<string, FsValue> } }).mapValue?.fields ?? {}) as GdirEntry);
      if (dir.some((x) => normN(String(x.n ?? "")) === normN(name))) throw new Error("Já existe um negócio com esse nome na Guía. Mude o nome ou corrija o que já existe na Central.");
      const gcat = (site?.fields?.gcat ? fromFields({ gcat: site.fields.gcat }).gcat : null) as GuiaCat | null;
      const cat = resolveGuiaCat(gcat, g.cat ?? a.guiaCat ?? null, g.newCat ?? null, g.sub ?? null);
      linkRef = linkRef ?? newGuId(dir);
      const entry = guiaEntry(linkRef, name, { ...g, pk }, cat.g, cat.sub, wa, now);
      const fields: Record<string, FsValue> = { gdir: { arrayValue: { values: [...list, toFs(entry)] } } };
      if (cat.gcat) fields.gcat = toFs(cat.gcat);
      try {
        await fsRaw(sa, token, "platform/sitio", { method: "PATCH", mask: cat.gcat ? ["gdir", "gcat"] : ["gdir"], body: { fields }, updateTime: site?.updateTime });
        guiaOut = { bio: guiaBioLink([...dir, entry], linkRef), page: "https://guiadesantarita.com/" };
        break;
      } catch (e) {
        if ((e as { status?: number }).status !== 400 && (e as { status?: number }).status !== 409 && (e as { status?: number }).status !== 412 || tries >= 2) throw e;
      }
    }
  }
  if (aliado) return { externalId: "", linkRef, planName: plan.n ?? null, ...(guiaOut ? { guia: guiaOut } : {}) };
  await fsRaw(sa, token, `billing/${id}`, {
    method: "PATCH", mustNotExist: true,
    body: { fields: toFields({
      sys: a.sys, name, city: (a.city ?? "").trim(), plan: plan.id, contact: [a.contact, a.phone].filter(Boolean).join(" · ").slice(0, 120), note: "Criado pelo Painel Araújo Tech",
      created: now, due: a.firstDue, status: "ativo", ...(trial ? { trial } : {}), siteExtra: false, pays, ...(a.sys === "guia" ? { web: false } : {}),
      ...(lockPrice ? { lockPrice } : {}), ...(lic !== licKeyOf({ id, name }) ? { lic } : {}), cmNew: true, stSrc: "comercial", stAt: now,
    }) },
  });
  await fsRaw(sa, token, `licencias/${lic}`, { method: "PATCH", body: { fields: toFields({ status: "activo", name, sys: a.sys, updated: now, ...agLic(plan) }) } });
  if (a.sys === "pulpito" || a.sys === "iglesia") linkRef = lic;
  return { externalId: id, linkRef, planName: plan.n ?? null, ...(guiaOut ? { guia: guiaOut } : {}) };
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

/** Planos da Central por sistema (para escolher no Criar acesso). Sem a chave, lista vazia. */
export async function centralPlans(): Promise<{ id: string; n: string; price: number; sys: CentralSys }[]> {
  const sa = serviceAccount();
  if (!sa) return [];
  try {
    const token = await accessToken(sa);
    const cfgDoc = await fsRaw(sa, token, "platform/config", { readMask: ["plans"] });
    const plans = (((cfgDoc?.fields ? fromFields(cfgDoc.fields).plans : null) as Plan[] | null) ?? []).filter((p) => p && p.id);
    return plans
      .map((p) => ({ id: String(p.id), n: String(p.n || p.id), price: Number(p.price) || 0, sys: (p.sys || "catalogo") as CentralSys }))
      .filter((p) => CENTRAL_SYS_LIST.includes(p.sys));
  } catch {
    return [];
  }
}

/** Categorias de negócio da Guía com as subcategorias (abas). */
export async function guiaCategoriesFull(): Promise<{ k: string; n: string; tabs: { k: string; n: string }[] }[]> {
  const sa = serviceAccount();
  const def = GD_DEF.map((c) => ({ k: c.k, n: c.n.pt, tabs: [] as { k: string; n: string }[] }));
  if (!sa) return def;
  try {
    const token = await accessToken(sa);
    const site = await fsRaw(sa, token, "platform/sitio", { readMask: ["gcat"] });
    const cat = (site?.fields ? fromFields(site.fields).gcat : null) as GuiaCat | null;
    const list = (cat?.neg ?? []).filter((g) => g && keyOk(g.k)).map((g) => ({
      k: g.k, n: g.n?.pt || g.n?.es || g.k,
      tabs: (g.tabs ?? []).filter((t) => t && keyOk(t.k)).map((t) => ({ k: t.k, n: t.n?.pt || t.n?.es || t.k })),
    }));
    return list.length ? list : def;
  } catch {
    return def;
  }
}

/**
 * Fim do teste na Central, como o "Pagou hoje · vence em 30 dias": tira o teste (trial/trialFrom),
 * registra o pagamento de hoje, fixa o valor e o próximo vencimento. Reativa se estava suspenso.
 */
export async function endCentralTrial(externalId: string, a: { today: string; due: string; amount: number; paid: number }) {
  const sa = serviceAccount();
  if (!sa) throw new Error("Falta a chave do Firebase na Vercel");
  if (!/^[A-Za-z0-9_-]{1,160}$/.test(externalId)) throw new Error("Id do cliente na Central inválido");
  const token = await accessToken(sa);
  const doc = await fsRaw(sa, token, `billing/${externalId}`, { readMask: ["pays"] });
  if (!doc) throw new Error("Cliente não encontrado na Central");
  const pays = ((fromFields(doc.fields ?? {}) as { pays?: unknown[] }).pays ?? []).filter(Boolean);
  const now = new Date().toISOString();
  // trial e trialFrom ficam fora do corpo: com a máscara, a Central apaga os dois
  await fsRaw(sa, token, `billing/${externalId}`, {
    method: "PATCH", mask: ["trial", "trialFrom", "due", ...(a.amount > 0 ? ["lockPrice"] : []), "pays", "status", "stSrc", "stAt"],
    body: { fields: toFields({
      due: a.due, ...(a.amount > 0 ? { lockPrice: Math.round(a.amount) } : {}), pays: [...pays, ...(a.paid > 0 ? [{ date: a.today, v: Math.round(a.paid) }] : [])],
      status: "ativo", stSrc: "comercial", stAt: now,
    }) },
  });
}
