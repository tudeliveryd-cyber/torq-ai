// Etapa 3: bloquear/liberar na Central (Firestore simulado; nada sai do computador).
// Uso: npx tsx --conditions=react-server --tsconfig tsconfig.json tests/unit/bloqueio.test.mts
import { generateKeyPairSync } from "node:crypto";
const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
process.env.FIREBASE_SERVICE_ACCOUNT = JSON.stringify({ project_id: "teste", client_email: "x@teste.iam.gserviceaccount.com", private_key: privateKey.export({ type: "pkcs8", format: "pem" }) });

type Fields = Record<string, unknown>;
const db: Record<string, { fields: Fields }> = {};
const calls: { method: string; path: string; mask: string[]; body?: { fields: Fields } }[] = [];
const s = (v: string) => ({ stringValue: v });
const b = (v: boolean) => ({ booleanValue: v });
const entry = (id: string, n: string, extra: Fields = {}) => ({ mapValue: { fields: { id: s(id), n: s(n), on: b(true), pr: b(true), lg: s("data:image/png;base64,AAAA"), ...extra } } });
function reset() {
  for (const k of Object.keys(db)) delete db[k];
  calls.length = 0;
  db["billing/guia-bom-corte"] = { fields: { name: s("Bom Corte"), sys: s("guia"), status: s("ativo"), pass: s("segredo") } };
  db["billing/loja-x"] = { fields: { name: s("Loja X"), status: s("ativo") } };
  db["shops/loja-x"] = { fields: { status: s("ativo") } };
  db["billing/salao-ana"] = { fields: { name: s("Salão Ána"), sys: s("agenda"), status: s("ativo") } };
  db["platform/sitio"] = { fields: { gdir: { arrayValue: { values: [entry("d1", "Bom  Corte"), entry("d2", "Outro"), entry("d3", "Fechado", { on: b(false) })] } }, gads: { arrayValue: { values: [] } } } };
}
globalThis.fetch = (async (url: string, init?: { method?: string; body?: string }) => {
  const u = new URL(url);
  if (u.hostname === "oauth2.googleapis.com") return new Response(JSON.stringify({ access_token: "tok", expires_in: 3600 }), { status: 200 });
  const path = decodeURIComponent(u.pathname.split("/documents/")[1]);
  const method = init?.method ?? "GET";
  const body = init?.body ? JSON.parse(init.body) : undefined;
  calls.push({ method, path, mask: u.searchParams.getAll("updateMask.fieldPaths"), body });
  if (method === "GET") return db[path] ? new Response(JSON.stringify(db[path]), { status: 200 }) : new Response("{}", { status: 404 });
  db[path] = { fields: { ...(db[path]?.fields ?? {}), ...body.fields } };
  return new Response(JSON.stringify(db[path]), { status: 200 });
}) as typeof fetch;

const { setCentralBlocked, licKeyOf } = await import("../../lib/connectors/central");
let ok = 0, total = 0;
function check(name: string, got: unknown, want: unknown) {
  total++; const pass = JSON.stringify(got) === JSON.stringify(want); if (pass) ok++;
  console.log(`${pass ? "PASS" : "FAIL"} ${name}${pass ? "" : ` → veio ${JSON.stringify(got)}, esperado ${JSON.stringify(want)}`}`);
}
const gdir = () => (db["platform/sitio"].fields.gdir as { arrayValue: { values: { mapValue: { fields: Fields } }[] } }).arrayValue.values.map((e) => e.mapValue.fields);

reset();
let r = await setCentralBlocked("guia-bom-corte", true, null);
check("Guía: achou a ficha pelo nome (sem acento/espaço)", r.linkRef, "d1");
check("Guía: ficha some (on false, cmOff)", [gdir()[0].on, gdir()[0].cmOff], [b(false), b(true)]);
check("Guía: outras fichas intactas, com imagem", [gdir()[1].on, gdir()[1].lg, gdir()[2].on], [b(true), s("data:image/png;base64,AAAA"), b(false)]);
check("Guía: só gdir e gads (banners da Capa) são gravados", calls.find((c) => c.path === "platform/sitio" && c.method === "PATCH")?.mask, ["gdir", "gads"]);
check("Cadastro na Central fica suspenso, marcado pelo Comercial", [db["billing/guia-bom-corte"].fields.status, db["billing/guia-bom-corte"].fields.stSrc], [s("suspenso"), s("comercial")]);
check("Senha do cadastro não é tocada", db["billing/guia-bom-corte"].fields.pass, s("segredo"));
check("Licença da Guía suspensa", (db[`licencias/${licKeyOf({ id: "guia-bom-corte", name: "Bom Corte" })}`]?.fields.status), s("suspenso"));
r = await setCentralBlocked("guia-bom-corte", false, "d1");
check("Guía: liberar devolve a ficha", [gdir()[0].on, gdir()[0].cmOff], [b(true), b(false)]);
check("Cadastro volta a ativo", db["billing/guia-bom-corte"].fields.status, s("ativo"));

reset();
db["platform/sitio"].fields.gdir = { arrayValue: { values: [entry("d1", "Bom Corte", { on: b(false) })] } };
await setCentralBlocked("guia-bom-corte", false, "d1");
check("Ficha desligada por outro motivo não volta ao liberar", gdir()[0].on, b(false));

reset();
await setCentralBlocked("loja-x", true, null);
check("Vitrix: catálogo suspenso", db["shops/loja-x"].fields.status, s("suspenso"));
check("Vitrix: não grava licença", calls.some((c) => c.path.startsWith("licencias/")), false);

reset();
await setCentralBlocked("salao-ana", true, null);
check("Agenda: licença com o mesmo nome da Central", db["licencias/salao-ana"]?.fields.status, s("suspenso"));

reset();
db["platform/sitio"].fields.gdir = { arrayValue: { values: [entry("d1", "Bom Corte"), entry("d9", "bom corte")] } };
let err = ""; try { await setCentralBlocked("guia-bom-corte", true, null); } catch (e) { err = (e as Error).message; }
check("Duas fichas com o mesmo nome: avisa e não mexe", [err.includes("mais de uma"), gdir()[0].on], [true, b(true)]);
err = ""; try { await setCentralBlocked("nao-existe", true, null); } catch (e) { err = (e as Error).message; }
check("Cliente que não existe na Central", err, "Cliente não encontrado na Central");
err = ""; try { await setCentralBlocked("../platform/config", true, null); } catch (e) { err = (e as Error).message; }
check("Id inválido é recusado", err, "Id do cliente na Central inválido");

console.log(`\n${ok}/${total} verificações passaram`);
if (ok !== total) process.exit(1);
