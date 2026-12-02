// Criar cliente direto na Central (Firestore e login simulados; nada sai do computador) + tokens do Pagopar.
// Uso: npx tsx --conditions=react-server --tsconfig tsconfig.json tests/unit/criar-central.test.mts
import { generateKeyPairSync, createHash } from "node:crypto";
const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
process.env.FIREBASE_SERVICE_ACCOUNT = JSON.stringify({ project_id: "teste", client_email: "x@teste.iam.gserviceaccount.com", private_key: privateKey.export({ type: "pkcs8", format: "pem" }) });

type Fields = Record<string, unknown>;
const db: Record<string, { fields: Fields }> = {};
const authUsers: { email: string; password: string }[] = [];
const scopes: string[] = [];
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
  if (method === "GET") return db[rest] ? new Response(JSON.stringify(db[rest]), { status: 200 }) : new Response("{}", { status: 404 });
  if (u.searchParams.get("currentDocument.exists") === "false" && db[rest]) return new Response("{}", { status: 409 });
  const body = JSON.parse(init!.body!);
  db[rest] = { fields: { ...(db[rest]?.fields ?? {}), ...body.fields } };
  return new Response(JSON.stringify(db[rest]), { status: 200 });
}) as typeof fetch;

const { createCentralClient, vitrixCfg, tmpPass } = await import("../../lib/connectors/central-create");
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

// Pagopar
const sha1 = (x: string) => createHash("sha1").update(x).digest("hex");
check("Pagopar: token do pedido = sha1(privada + id + monto)", startToken("PRIV", "abc", 100000), sha1("PRIVabc100000"));
check("Pagopar: aviso válido só com o token certo", [validNotifyToken("PRIV", "h1", sha1("PRIVh1")), validNotifyToken("PRIV", "h1", sha1("PRIVh2")), validNotifyToken("PRIV", "h1", "")], [true, false, false]);
check("Pagopar: data em Assunção", pagoparDate(Date.parse("2026-12-02T03:00:00Z")), "2026-12-02 00:00:00");

console.log(`\n${ok}/${total} ok`);
if (ok !== total) process.exit(1);
