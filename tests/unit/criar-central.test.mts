// Criar cliente direto na Central (Firestore e login simulados; nada sai do computador) + tokens do Pagopar.
// Uso: npx tsx --conditions=react-server --tsconfig tsconfig.json tests/unit/criar-central.test.mts
import { generateKeyPairSync, createHash } from "node:crypto";
const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
process.env.FIREBASE_SERVICE_ACCOUNT = JSON.stringify({ project_id: "teste", client_email: "x@teste.iam.gserviceaccount.com", private_key: privateKey.export({ type: "pkcs8", format: "pem" }) });

type Fields = Record<string, unknown>;
const db: Record<string, { fields: Fields }> = {};
const authUsers: { email: string; password: string }[] = [];
const scopes: string[] = [];
const ver: Record<string, number> = {};
let bumpSitioOnce = false; // simula alguém salvando a Guía entre a leitura e a gravação
const s = (v: string) => ({ stringValue: v });
const plan = (id: string, n: string, sys: string, price: number, extra: Fields = {}) => ({ mapValue: { fields: { id: s(id), n: s(n), sys: s(sys), price: { integerValue: String(price) }, ...extra } } });
function reset() {
  for (const k of Object.keys(db)) delete db[k];
  authUsers.length = 0;
  db["platform/config"] = { fields: { plans: { arrayValue: { values: [plan("basico", "Básico", "catalogo", 150000, { max: { integerValue: "30" } }), plan("ag-prof", "Profissional", "agenda", 200000), plan("gu-1", "Guía destaque", "guia", 80000)] } } } };
  db["billing/pizzabella"] = { fields: { name: s("Pizza Bella"), plan: s("basico") } };
  db["billing/agenda-salao-ana"] = { fields: { name: s("Salão Ana"), sys: s("agenda") } };
  db["licencias/salao-ana"] = { fields: { status: s("activo") } };
  db["platform/sitio"] = { fields: { gdir: { arrayValue: { values: [{ mapValue: { fields: { id: s("d1"), n: s("Outro") } } }] } }, gads: { arrayValue: { values: [] } } } };
}
const fromFs = (v: Record<string, unknown>): unknown => "stringValue" in v ? v.stringValue : "integerValue" in v ? Number(v.integerValue) : "booleanValue" in v ? v.booleanValue : "nullValue" in v ? null : "arrayValue" in v ? (((v.arrayValue as { values?: Record<string, unknown>[] }).values) ?? []).map(fromFs) : "mapValue" in v ? Object.fromEntries(Object.entries(((v.mapValue as { fields?: Record<string, Record<string, unknown>> }).fields) ?? {}).map(([k, x]) => [k, fromFs(x)])) : v;
const get = (path: string) => db[path] ? Object.fromEntries(Object.entries(db[path].fields).map(([k, v]) => [k, fromFs(v as Record<string, unknown>)])) as Record<string, unknown> : null;
globalThis.fetch = (async (url: string, init?: { method?: string; body?: string }) => {
  const u = new URL(url);
  if (u.hostname === "oauth2.googleapis.com") { scopes.push(JSON.parse(Buffer.from(new URLSearchParams(init!.body as string).get("assertion")!.split(".")[1], "base64url").toString()).scope); return new Response(JSON.stringify({ access_token: "tok", expires_in: 3600 }), { status: 200 }); }
  if (u.hostname === "identitytoolkit.googleapis.com") { const b = JSON.parse(init!.body!); authUsers.push(b); return new Response(JSON.stringify({ localId: `uid${authUsers.length}` }), { status: 200 }); }
  const rest = decodeURIComponent(u.pathname.split("/documents/")[1] ?? "");
  const method = init?.method ?? "GET";
  if (method === "GET" && !rest.includes("/") && ["billing"].includes(rest)) {
    const docs = Object.keys(db).filter((k) => k.startsWith(`${rest}/`)).map((k) => ({ name: `projects/teste/databases/(default)/documents/${k}`, fields: db[k].fields }));
    return new Response(JSON.stringify({ documents: docs }), { status: 200 });
  }
  if (method === "GET") {
    if (!db[rest]) return new Response("{}", { status: 404 });
    const out = { ...db[rest], updateTime: `t${ver[rest] ?? 0}` };
    if (rest === "platform/sitio" && bumpSitioOnce) { bumpSitioOnce = false; ver[rest] = (ver[rest] ?? 0) + 1; }
    return new Response(JSON.stringify(out), { status: 200 });
  }
  if (u.searchParams.get("currentDocument.exists") === "false" && db[rest]) return new Response("{}", { status: 409 });
  const pre = u.searchParams.get("currentDocument.updateTime");
  if (pre && pre !== `t${ver[rest] ?? 0}`) return new Response("{}", { status: 400 });
  ver[rest] = (ver[rest] ?? 0) + 1;
  const body = JSON.parse(init!.body!);
  db[rest] = { fields: { ...(db[rest]?.fields ?? {}), ...body.fields } };
  return new Response(JSON.stringify(db[rest]), { status: 200 });
}) as typeof fetch;

const { createCentralClient, vitrixCfg, tmpPass, guH, hashStr, guiaBioLink, putGuiaImage, guiaPk } = await import("../../lib/connectors/central-create");
const { startToken, validNotifyToken, pagoparDate } = await import("../../lib/pagopar");

let ok = 0, total = 0;
function check(name: string, got: unknown, want: unknown) {
  total++;
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (pass) ok++;
  console.log(`${pass ? "PASS" : "FAIL"} ${name}${pass ? "" : ` → veio ${JSON.stringify(got)}, esperado ${JSON.stringify(want)}`}`);
}

// Vitrix
reset();
const v = await createCentralClient({ sys: "catalogo", name: "Pizza Bella", contact: "Ana", phone: "0982 111 222", city: "Santa Rita", amount: 120000, firstDue: "2026-12-09", today: "2026-12-02", ramo: "pizzeria" });
check("Vitrix: id novo sem repetir (pizzabella → pizzabella2)", v.externalId, "pizzabella2");
const bill = get("billing/pizzabella2")!;
check("Vitrix: cadastro com plano, vencimento, dias grátis, valor e marca do Painel", [bill.plan, bill.due, bill.trial, bill.lockPrice, bill.status, bill.ramo, bill.stSrc, bill.wa], ["basico", "2026-12-09", 7, 120000, "ativo", "pizzeria", "comercial", "595982111222"]);
const shop = get("shops/pizzabella2")!;
const cfg = JSON.parse(String(shop.cfg));
check("Vitrix: catálogo do ramo com o nome e WhatsApp do cliente", [cfg.store.name, cfg.store.whatsapp, cfg.store.ramo, cfg.products.length > 3, cfg.store.address], ["Pizza Bella", "595982111222", "pizzeria", true, "Santa Rita, Alto Paraná"]);
check("Vitrix: limites do plano no catálogo", [(shop.lim as Fields).max, (shop.lim as Fields).due, (shop.lim as Fields).pg], [30, "2026-12-09", 120000]);
check("Vitrix: login do dono criado com senha provisória", [authUsers[0].email, /^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(authUsers[0].password), v.vitrix?.login, v.vitrix?.password === authUsers[0].password], ["pizzabella2@araujotechsistemas.com", true, "pizzabella2", true]);
check("Vitrix: shopUsers ligado à loja (troca a senha no 1º acesso)", get("shopUsers/uid1"), { shop: "pizzabella2", email: "pizzabella2@araujotechsistemas.com", role: "dono", mc: true });
check("Vitrix: login usa a permissão própria (cloud-platform)", scopes.includes("https://www.googleapis.com/auth/cloud-platform"), true);
check("Vitrix: links do catálogo e do painel", [v.vitrix?.catalog, v.vitrix?.panel], ["https://pizzabella2.araujotechsistemas.com/", "https://araujotechsistemas.com/painel/?loja=pizzabella2"]);

// Agenda (licença já usada → chave com sufixo, guardada em lic)
const a = await createCentralClient({ sys: "agenda", name: "Salão Ana", contact: "Ana", phone: "0981 000 000", city: "Santa Rita", amount: 0, firstDue: "2026-12-02", today: "2026-12-02" });
check("Agenda: id com sufixo", a.externalId, "agenda-salao-ana-2");
const ab = get("billing/agenda-salao-ana-2")!;
check("Agenda: cadastro, sem dias grátis, licença com nome próprio", [ab.sys, ab.plan, ab.trial ?? 0, ab.lic, ab.lockPrice ?? null], ["agenda", "ag-prof", 0, "salao-ana-2", null]);
const lic = get("licencias/salao-ana-2")!;
check("Agenda: licença ativa com plano e recursos", [lic.status, lic.sys, lic.plan, (lic.feats as Fields).proLogin], ["activo", "agenda", "crecimiento", true]);
check("Agenda: licença antiga intocada", get("licencias/salao-ana"), { status: "activo" });

// Guía: ficha entra na Guía
const g = await createCentralClient({ sys: "guia", name: "Ferretería Sol", contact: null, phone: "0983 333 444", city: "Santa Rita", amount: 80000, firstDue: "2026-12-12", today: "2026-12-02", guiaCat: "home" });
const gdir = get("platform/sitio")!.gdir as Fields[];
check("Guía: ficha nova no fim, com categoria, WhatsApp e ligada ao cliente", [gdir.length, gdir[1].n, gdir[1].g, gdir[1].wa, gdir[1].on, gdir[1].id === g.linkRef], [2, "Ferretería Sol", "home", "595983333444", true, true]);
check("Guía: resto da Guía intocado", (get("platform/sitio")!.gads as unknown[]).length, 0);
check("Guía: cadastro sem web e licença", [get(`billing/${g.externalId}`)!.web, get(`billing/${g.externalId}`)!.trial, get("licencias/ferreteria-sol")!.status], [false, 10, "activo"]);

// Sem plano do sistema: erro antes de gravar
let err = "";
try { await createCentralClient({ sys: "pulpito", name: "Igreja Luz", contact: null, phone: null, city: null, amount: 0, firstDue: "2026-12-05", today: "2026-12-02" }); } catch (e) { err = (e as Error).message; }
check("Sem plano do sistema: avisa e não grava", [err.includes("plano"), Object.keys(db).some((k) => k.includes("igreja-luz"))], [true, false]);

// Catálogo do ramo "otro" quando o ramo não existe; nome com aspas não quebra
const c2 = vitrixCfg("naoexiste", 'Bar "Do Zé"', "595", null);
check("Ramo desconhecido usa o modelo genérico e nome com aspas", [c2.store.name, c2.store.address, (c2.store.bairros as unknown[]).length > 0], ['Bar "Do Zé"', "Santa Rita, Alto Paraná", true]);
check("Senha provisória no formato da Central", /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/.test(tmpPass()), true);


// ---------- Guía completa (empresa com plano pago) ----------
reset();
db["platform/config"] = { fields: { plans: { arrayValue: { values: [plan("gp", "Presencia", "guia", 200000), plan("gr", "Recomendado", "guia", 400000), plan("gpo", "Portada", "guia", 750000)] } } } };
db["platform/sitio"].fields.gcat = { mapValue: { fields: { neg: { arrayValue: { values: [{ mapValue: { fields: { k: s("food"), n: { mapValue: { fields: { es: s("Comida y bebidas"), pt: s("Comida e bebidas") } } }, ic: s(""), kw: s(""), tabs: { arrayValue: { values: [{ mapValue: { fields: { k: s("pizza"), n: { mapValue: { fields: { es: s("Pizzerías"), pt: s("Pizzarias") } } } } } }] } } } } }] } }, pub: { arrayValue: { values: [{ mapValue: { fields: { k: s("gob"), n: { mapValue: { fields: { es: s("Gobierno"), pt: s("Governo") } } } } } }] } } } } };
const days = [0, 1, 2, 3, 4, 5, 6].map((k) => ({ on: k !== 0, a: ["08:00", "12:00"] as [string, string], b: ["14:00", "18:00"] as [string, string] }));
const ref = await putGuiaImage("pc", "data:image/jpeg;base64,QUJD");
check("Imagem grande vai para platform/sitio/gimg e volta a referência", [/^gimg:pccm[a-f0-9]{10}_[a-f0-9]{1,6}:[a-f0-9]+$/.test(ref), get(`platform/sitio/gimg/${ref.split(":")[1]}`)?.d], [true, "data:image/jpeg;base64,QUJD"]);
bumpSitioOnce = true;
const gf = await createCentralClient({
  sys: "guia", name: "Pizzaria Bella", contact: "Ana", phone: "0982 111 222", city: "Santa Rita", amount: 400000, firstDue: "2026-12-12", today: "2026-12-02", planId: "gr",
  guia: { d: "Pizzas e lanches", cat: "food", sub: "pizza", tel: "0985 555 666", wl: "0981 777 888", ls: "Bella Pizzas Centro", ig: "https://instagram.com/pizzabella/", a: "Av. Paraná 10", map: "https://maps.app.goo.gl/abc", mo: "", hrs: "Feriados fechado", dy: days, mu: "https://bella.com/menu", mt: "menu", lg: "data:image/jpeg;base64,TE9HTw==", lgh: "gimg:lhcmx_1a:abc12", ph: "data:image/jpeg;base64,UEg=", phh: ref, gl: ["gimg:glcm1_x:ff01", "javascript:alert(1)"], on: true },
});
const gd2 = get("platform/sitio")!.gdir as Record<string, unknown>[];
const e = gd2[gd2.length - 1];
check("Guía completa: dados da ficha", [e.n, e.g, e.sub, e.d, e.tel, e.wa, e.wl, e.ls, e.ig, e.a, e.map, e.hrs, e.mu, e.mt], ["Pizzaria Bella", "food", "pizza", "Pizzas e lanches", "0985 555 666", "595985555666", "0981 777 888", "Bella Pizzas Centro", "pizzabella", "Av. Paraná 10", "https://maps.app.goo.gl/abc", "Feriados fechado", "https://bella.com/menu", "menu"]);
check("Guía completa: plano Recomendado = pago com selo, sem capa", [e.pr, e.rc, e.po, e.qk, e.td, e.on, gf.planName], [true, true, false, false, false, true, "Recomendado"]);
check("Guía completa: fotos (logo, capa, galeria só com referência válida)", [e.lg, e.lgh, e.ph, e.phh, e.gl], ["data:image/jpeg;base64,TE9HTw==", "gimg:lhcmx_1a:abc12", "data:image/jpeg;base64,UEg=", ref, ["gimg:glcm1_x:ff01"]]);
check("Guía completa: horário por dia", [(e.dy as unknown[]).length, (e.dy as { on: boolean; a: string[] }[])[1].a, (e.dy as { on: boolean }[])[0].on], [7, ["08:00", "12:00"], false]);
check("Guía completa: link da bio com o nome próprio", gf.guia?.bio, "https://guiadesantarita.com/l/bella-pizzas-centro");
check("Guía completa: regravou quando a Guía mudou no meio (sem perder nada)", [gd2.length, gd2[0].n], [2, "Outro"]);
check("Guía completa: cobrança com o plano escolhido", get(`billing/${gf.externalId}`)!.plan, "gr");

// nova categoria
const gn = await createCentralClient({ sys: "guia", name: "Hotel Sol", contact: null, phone: "0983 000 111", city: null, amount: 750000, firstDue: "2026-12-12", today: "2026-12-02", planId: "gpo", guia: { newCat: "Hotéis", ig: "@hotelsol" } });
const site3 = get("platform/sitio")!;
const neg = (site3.gcat as { neg: { k: string; n: { es: string } }[]; pub: unknown[] });
const hk = neg.neg.find((c) => c.n.es === "Hotéis")?.k;
const he = (site3.gdir as Record<string, unknown>[]).find((x) => x.n === "Hotel Sol")!;
check("Nova categoria: criada na Guía e a ficha entra nela", [!!hk && /^x[a-z0-9]{1,6}$/.test(hk), he.g === hk, neg.neg.length, neg.pub.length, he.po, he.rc], [true, true, 2, 1, true, true]);
const gn2 = await createCentralClient({ sys: "guia", name: "Hotel Lua", contact: null, phone: null, city: null, amount: 200000, firstDue: "2026-12-12", today: "2026-12-02", guia: { newCat: "hoteis" } });
const he2 = (get("platform/sitio")!.gdir as Record<string, unknown>[]).find((x) => x.n === "Hotel Lua")!;
check("Nova categoria com nome que já existe: usa a existente; sem plano escolhido vai o 1º (Presença)", [he2.g === hk, (get("platform/sitio")!.gcat as { neg: unknown[] }).neg.length, he2.rc, gn2.planName], [true, 2, false, "Presencia"]);
let dupErr = "";
try { await createCentralClient({ sys: "guia", name: "pizzaria  bella", contact: null, phone: null, city: null, amount: 0, firstDue: "2026-12-12", today: "2026-12-02" }); } catch (x) { dupErr = (x as Error).message; }
check("Nome repetido na Guía: avisa e não grava", dupErr.includes("Já existe"), true);
let planErr = "";
try { await createCentralClient({ sys: "guia", name: "Outra Coisa", contact: null, phone: null, city: null, amount: 0, firstDue: "2026-12-12", today: "2026-12-02", planId: "basico" }); } catch (x) { planErr = (x as Error).message; }
check("Plano de outro sistema: recusa", planErr.includes("plano"), true);
// Aliado Tu Delivery: só a ficha, grátis, sem cobrança nem licença
const nBill = Object.keys(db).filter((k) => k.startsWith("billing/")).length;
const nLic = Object.keys(db).filter((k) => k.startsWith("licencias/")).length;
const al = await createCentralClient({ sys: "guia", name: "Lomitería Aliada", contact: null, phone: "0983 222 333", city: null, amount: 0, firstDue: "2026-12-02", today: "2026-12-02", guia: { td: true, cat: "food", ig: "@aliada" } });
const ae = (get("platform/sitio")!.gdir as Record<string, unknown>[]).find((x) => x.n === "Lomitería Aliada")!;
check("Aliado Tu Delivery: ficha com selo, sem plano pago", [ae.td, ae.pr, ae.rc, ae.po, ae.qk, ae.g, ae.ig, al.planName, al.externalId], [true, false, false, false, false, "food", "aliada", "Aliado Tu Delivery", ""]);
check("Aliado Tu Delivery: não cria cobrança nem licença", [Object.keys(db).filter((k) => k.startsWith("billing/")).length, Object.keys(db).filter((k) => k.startsWith("licencias/")).length], [nBill, nLic]);
check("Aliado Tu Delivery: tem link da bio", al.guia?.bio, "https://guiadesantarita.com/l/lomiteria-aliada");

// Mesmas contas da Central (copiadas de admin/index.html)
const guHCentral = (x: string) => { let h = 5381; for (let i = 0; i < x.length; i += 7) h = ((h << 5) + h + x.charCodeAt(i)) >>> 0; return (h >>> 0).toString(16) + (x.length % 4096).toString(16); };
const hashCentral = (x: string) => { let h = 2166136261; for (let i = 0; i < x.length; i += 5) { h ^= x.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + x.length.toString(36); };
const sample = "data:image/jpeg;base64," + "AbCd".repeat(3000);
check("Hashes iguais aos da Central", [guH(sample) === guHCentral(sample), hashStr(sample) === hashCentral(sample)], [true, true]);
check("Link da bio: nome repetido leva o começo do id", guiaBioLink([{ id: "aaaaa1", n: "Sol", pr: true }, { id: "bbbbb2", n: "Sol", qk: true }], "bbbbb2"), "https://guiadesantarita.com/l/sol-bbbbb");
check("Plano → pacote", [guiaPk("Presencia"), guiaPk("Recomendado"), guiaPk("Portada"), guiaPk("Capa"), guiaPk("Outro")], ["pres", "rec", "port", "port", null]);

// ---------- Vitrix como o "Nueva tienda" ----------
reset();
const vl = await createCentralClient({ sys: "catalogo", name: "Piscinas Sol", contact: null, phone: "0982 000 000", city: null, amount: 0, firstDue: "2026-12-09", today: "2026-12-02", ramo: "otro", planId: "basico",
  vitrixOpts: { sub: "Piscinas-Sol!", logo: "data:image/png;base64,TE9HTw==", domain: "https://piscinassol.com/", segc: "Venda de piscinas", cats: "Piscinas, Químicos; Acessórios", ig: "@piscinassol" } });
const vshop = get("shops/piscinassol")!;
const vcfg = JSON.parse(String(vshop.cfg));
const media = get("shops/piscinassol/media/p0")!.m as Record<string, string>;
check("Vitrix: endereço escolhido e login com ele", [vl.externalId, vl.vitrix?.login, vl.vitrix?.catalog], ["piscinassol", "piscinassol", "https://piscinassol.araujotechsistemas.com/"]);
check("Vitrix: logo nas mídias do catálogo", [vcfg.store.logo === `m:${hashStr("data:image/png;base64,TE9HTw==")}`, media[vcfg.store.logo], vshop.mediaCount], [true, "data:image/png;base64,TE9HTw==", 1]);
check("Vitrix: ramo livre com categorias próprias e Instagram", [vcfg.cats.map((c: { id: string }) => c.id), vcfg.products.length, vcfg.store.slogan.es, vcfg.store.instagram], [["piscinas", "quimicos", "acessorios"], 0, "Venda de piscinas", "piscinassol"]);
check("Vitrix: domínio e ramo no cadastro", [get("billing/piscinassol")!.domain, (get("billing/piscinassol")!.seg as { pt: string }).pt], ["piscinassol.com", "Venda de piscinas"]);
let subErr = "";
try { await createCentralClient({ sys: "catalogo", name: "Outra", contact: null, phone: null, city: null, amount: 0, firstDue: "2026-12-09", today: "2026-12-02", vitrixOpts: { sub: "pizzabella" } }); } catch (x) { subErr = (x as Error).message; }
check("Vitrix: endereço já usado é recusado antes de criar o login", [subErr.includes("já está em uso"), authUsers.length], [true, 1]);

// Pagopar
const sha1 = (x: string) => createHash("sha1").update(x).digest("hex");
check("Pagopar: token do pedido = sha1(privada + id + monto)", startToken("PRIV", "abc", 100000), sha1("PRIVabc100000"));
check("Pagopar: aviso válido só com o token certo", [validNotifyToken("PRIV", "h1", sha1("PRIVh1")), validNotifyToken("PRIV", "h1", sha1("PRIVh2")), validNotifyToken("PRIV", "h1", "")], [true, false, false]);
check("Pagopar: data em Assunção", pagoparDate(Date.parse("2026-12-02T03:00:00Z")), "2026-12-02 00:00:00");

console.log(`\n${ok}/${total} ok`);
if (ok !== total) process.exit(1);
