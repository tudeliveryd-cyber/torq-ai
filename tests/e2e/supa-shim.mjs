// Substituto local (somente para testes) das APIs Auth e REST do Supabase,
// sobre o PostgreSQL real com RLS. Implementa apenas o subconjunto usado pelo TORQ AI.
import http from "node:http";
import crypto from "node:crypto";
import pg from "pg";
import fs from "node:fs";
import path from "node:path";

const STORAGE_DIR = "/tmp/torq-storage";
const SERVICE_KEY = "test-service-key";

const PORT = 54321;
const SECRET = "test-jwt-secret";
// Colunas "date" voltam como texto (AAAA-MM-DD), igual ao Supabase de verdade
pg.types.setTypeParser(1082, (v) => v);
const pool = new pg.Pool({ host: "/tmp", port: 5499, user: "postgres", database: process.env.DB || "e2e" });
const log = (...a) => process.env.VERBOSE && console.log(...a);

// ---------- JWT HS256 ----------
const b64u = (b) => Buffer.from(b).toString("base64url");
function sign(payload) {
  const h = b64u(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const p = b64u(JSON.stringify(payload));
  const s = crypto.createHmac("sha256", SECRET).update(`${h}.${p}`).digest("base64url");
  return `${h}.${p}.${s}`;
}
function verify(token) {
  const [h, p, s] = (token || "").split(".");
  if (!s) return null;
  const exp = crypto.createHmac("sha256", SECRET).update(`${h}.${p}`).digest("base64url");
  if (exp !== s) return null;
  const payload = JSON.parse(Buffer.from(p, "base64url").toString());
  if (payload.exp < Date.now() / 1000) return null;
  return payload;
}
const refreshTokens = new Map();
const linkTokens = new Map();
// Uma sessão por conta (opção "Enforce single session per user" do Supabase), ligada nos testes por /__single
const latestSid = new Map();
const refreshSids = new Map();
let singleSession = false;

function userJson(row) {
  return {
    id: row.id,
    aud: "authenticated",
    role: "authenticated",
    email: row.email,
    email_confirmed_at: new Date().toISOString(),
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: row.raw_user_meta_data || {},
    identities: [{ id: row.id, user_id: row.id, provider: "email", identity_data: { email: row.email } }],
    created_at: new Date().toISOString(),
  };
}
function session(row, keepSid) {
  const now = Math.floor(Date.now() / 1000);
  // Login novo cria a sessão mais recente; renovação mantém a sessão de origem
  const sid = keepSid ?? crypto.randomUUID();
  if (!keepSid) latestSid.set(row.id, sid);
  const access = sign({ sub: row.id, role: "authenticated", aud: "authenticated", email: row.email, exp: now + 3600, iat: now, session_id: sid });
  const refresh = crypto.randomBytes(16).toString("hex");
  refreshTokens.set(refresh, row.id);
  refreshSids.set(refresh, sid);
  return { access_token: access, token_type: "bearer", expires_in: 3600, expires_at: now + 3600, refresh_token: refresh, user: userJson(row) };
}

// ---------- HTTP helpers ----------
const send = (res, status, body, headers = {}) => {
  res.writeHead(status, { "Content-Type": "application/json", "Access-Control-Expose-Headers": "Content-Range", ...headers });
  res.end(body === undefined ? "" : JSON.stringify(body));
};
const readBody = (req) =>
  new Promise((r) => {
    let d = "";
    req.on("data", (c) => (d += c));
    req.on("end", () => r(d ? JSON.parse(d) : {}));
  });
const authUser = (req) => verify((req.headers.authorization || "").replace(/^Bearer /, ""));
const isService = (req) => (req.headers.authorization || "") === `Bearer ${SERVICE_KEY}` || req.headers.apikey === SERVICE_KEY;
const roleOf = (req) => (isService(req) ? { role: "service_role", sub: "" } : (() => { const c = authUser(req); return c ? { role: "authenticated", sub: c.sub } : { role: "anon", sub: "" }; })());
const readRaw = (req) => new Promise((r) => { const parts = []; req.on("data", (c) => parts.push(c)); req.on("end", () => r(Buffer.concat(parts))); });

async function asRole(req, fn) {
  const { role, sub } = roleOf(req);
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query(`set local role ${role}`);
    await client.query("select set_config('request.jwt.claim.sub', $1, true)", [sub]);
    const out = await fn(client);
    await client.query("commit");
    return out;
  } catch (e) {
    await client.query("rollback").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

// ---------- Storage (subconjunto da API do Supabase Storage) ----------
const filePath = (bucket, name) => path.join(STORAGE_DIR, bucket, name);
// Lista de objetos vai para coluna jsonb (como o PostgREST); lista simples continua como array do Postgres
const jsonArr = (v) => (Array.isArray(v) && v.some((x) => x !== null && typeof x === "object") ? JSON.stringify(v) : v);
const storageErr = (res, status, message) => send(res, status, { statusCode: String(status), error: message, message });

async function storage(req, res, url) {
  const rest = decodeURIComponent(url.pathname.replace("/storage/v1/", ""));
  // Download por URL assinada
  if (req.method === "GET" && rest.startsWith("object/sign/")) {
    const claims = verify(url.searchParams.get("token"));
    const target = rest.replace("object/sign/", "");
    if (!claims || claims.url !== target) return storageErr(res, 400, "InvalidSignature");
    const [bucket, ...name] = target.split("/");
    const f = filePath(bucket, name.join("/"));
    if (!fs.existsSync(f)) return storageErr(res, 404, "not_found");
    res.writeHead(200, { "Content-Type": "application/octet-stream" });
    return res.end(fs.readFileSync(f));
  }
  // Assinatura em lote
  if (req.method === "POST" && /^object\/sign\/[^/]+$/.test(rest)) {
    const bucket = rest.split("/")[2];
    const body = await readBody(req);
    const out = await asRole(req, async (c) => {
      const { rows } = await c.query("select name from storage.objects where bucket_id = $1 and name = any($2)", [bucket, body.paths]);
      const ok = new Set(rows.map((r) => r.name));
      return body.paths.map((p) => ({
        path: p,
        signedURL: ok.has(p) ? `/object/sign/${bucket}/${p}?token=${sign({ url: `${bucket}/${p}`, exp: Math.floor(Date.now() / 1000) + body.expiresIn })}` : null,
        error: ok.has(p) ? null : "Either the object does not exist or you do not have access to it",
      }));
    });
    return send(res, 200, out);
  }
  // Listagem de uma pasta (list)
  if (req.method === "POST" && /^object\/list\/[^/]+$/.test(rest)) {
    const bucket = rest.split("/")[2];
    const body = await readBody(req);
    const prefix = String(body.prefix ?? "").replace(/\/$/, "");
    const like = `${prefix ? prefix + "/" : ""}${body.search ?? ""}%`;
    const desc = body.sortBy?.order === "desc";
    const rows = await asRole(req, async (c) => (await c.query(`select id, name from storage.objects where bucket_id=$1 and name like $2 order by name ${desc ? "desc" : "asc"} limit $3`, [bucket, like, body.limit ?? 100])).rows);
    return send(res, 200, rows.map((r) => ({ id: r.id, name: r.name.slice(prefix ? prefix.length + 1 : 0) })).filter((r) => !r.name.includes("/")));
  }
  // Envio por URL assinada (createSignedUploadUrl / uploadToSignedUrl)
  if (req.method === "POST" && rest.startsWith("object/upload/sign/")) {
    const target = rest.replace("object/upload/sign/", "");
    return send(res, 200, { url: `/object/upload/sign/${target}?token=${sign({ upload: target, exp: Math.floor(Date.now() / 1000) + 7200 })}` });
  }
  if (req.method === "PUT" && rest.startsWith("object/upload/sign/")) {
    const target = rest.replace("object/upload/sign/", "");
    const claims = verify(url.searchParams.get("token"));
    if (!claims || claims.upload !== target) return storageErr(res, 400, "InvalidSignature");
    const [bucket, ...name] = target.split("/");
    const key = name.join("/");
    const bytes = await readRaw(req);
    try {
      const row = (await pool.query("insert into storage.objects (bucket_id, name) values ($1, $2) returning id", [bucket, key])).rows[0];
      fs.mkdirSync(path.dirname(filePath(bucket, key)), { recursive: true });
      fs.writeFileSync(filePath(bucket, key), bytes);
      return send(res, 200, { Id: row.id, Key: target });
    } catch (e) {
      return storageErr(res, e.code === "23505" ? 409 : 403, e.message);
    }
  }
  // Assinatura individual
  if (req.method === "POST" && rest.startsWith("object/sign/")) {
    const [bucket, ...name] = rest.replace("object/sign/", "").split("/");
    const key = name.join("/");
    const body = await readBody(req);
    const found = await asRole(req, async (c) => (await c.query("select 1 from storage.objects where bucket_id=$1 and name=$2", [bucket, key])).rowCount);
    if (!found) return storageErr(res, 400, "not_found");
    return send(res, 200, { signedURL: `/object/sign/${bucket}/${key}?token=${sign({ url: `${bucket}/${key}`, exp: Math.floor(Date.now() / 1000) + (body.expiresIn || 60) })}` });
  }
  // Remoção
  if (req.method === "DELETE" && /^object\/[^/]+$/.test(rest)) {
    const bucket = rest.split("/")[1];
    const body = await readBody(req);
    const removed = await asRole(req, async (c) => (await c.query("delete from storage.objects where bucket_id=$1 and name = any($2) returning name, id", [bucket, body.prefixes])).rows);
    for (const r of removed) fs.rmSync(filePath(bucket, r.name), { force: true });
    return send(res, 200, removed.map((r) => ({ name: r.name, id: r.id, bucket_id: bucket })));
  }
  if (rest.startsWith("object/")) {
    const [bucket, ...name] = rest.replace("object/", "").split("/");
    const key = name.join("/");
    // Envio
    if (req.method === "POST" || req.method === "PUT") {
      const bytes = await readRaw(req);
      try {
        const row = await asRole(req, async (c) => (await c.query("insert into storage.objects (bucket_id, name) values ($1, $2) returning id", [bucket, key])).rows[0]);
        fs.mkdirSync(path.dirname(filePath(bucket, key)), { recursive: true });
        fs.writeFileSync(filePath(bucket, key), bytes);
        return send(res, 200, { Id: row.id, Key: `${bucket}/${key}` });
      } catch (e) {
        return storageErr(res, e.code === "23505" ? 409 : 403, e.message);
      }
    }
    // Download autenticado
    if (req.method === "GET") {
      const found = await asRole(req, async (c) => (await c.query("select 1 from storage.objects where bucket_id=$1 and name=$2", [bucket, key])).rowCount);
      if (!found || !fs.existsSync(filePath(bucket, key))) return storageErr(res, 400, "not_found");
      res.writeHead(200, { "Content-Type": "application/octet-stream" });
      return res.end(fs.readFileSync(filePath(bucket, key)));
    }
  }
  return send(res, 404, { msg: `storage: ${req.method} ${rest} não implementado no shim` });
}

// ---------- Auth ----------
async function auth(req, res, url) {
  const path = url.pathname.replace("/auth/v1", "");
  const body = ["POST", "PUT"].includes(req.method) ? await readBody(req) : {};
  if (req.method === "POST" && path === "/signup") {
    const exists = await pool.query("select 1 from auth.users where email=$1", [body.email]);
    if (exists.rowCount) return send(res, 422, { code: 422, error_code: "user_already_exists", msg: "User already registered" });
    const { rows } = await pool.query(
      "insert into auth.users (email, raw_user_meta_data, encrypted_password) values ($1,$2,$3) returning *",
      [body.email, body.data || {}, body.password],
    );
    // E-mails com "+confirm" simulam a confirmação de e-mail ativada (padrão do Supabase)
    if (body.email.includes("+confirm")) return send(res, 200, userJson(rows[0]));
    return send(res, 200, session(rows[0]));
  }
  if (req.method === "POST" && path === "/token") {
    const grant = url.searchParams.get("grant_type");
    let row;
    if (grant === "password") {
      ({ rows: [row] } = await pool.query("update auth.users set last_sign_in_at = now() where email=$1 and encrypted_password=$2 returning *", [body.email, body.password]));
      if (!row) return send(res, 400, { code: 400, error_code: "invalid_credentials", msg: "Invalid login credentials" });
    } else if (grant === "refresh_token") {
      const id = refreshTokens.get(body.refresh_token);
      const sid = refreshSids.get(body.refresh_token);
      if (!id || (singleSession && sid && latestSid.get(id) !== sid)) return send(res, 400, { code: 400, error_code: "refresh_token_not_found", msg: "Invalid Refresh Token" });
      ({ rows: [row] } = await pool.query("select * from auth.users where id=$1", [id]));
      return send(res, 200, session(row, sid));
    }
    return send(res, 200, session(row));
  }
  // Admin (chave secreta): dados de um usuário, como auth.admin.getUserById
  const adminUser = path.match(/^\/admin\/users\/([0-9a-f-]{36})$/);
  if (adminUser && req.method === "GET") {
    if (!isService(req)) return send(res, 401, { code: 401, error_code: "no_authorization", msg: "service key required" });
    const { rows } = await pool.query("select * from auth.users where id=$1", [adminUser[1]]);
    return rows[0] ? send(res, 200, userJson(rows[0])) : send(res, 404, { code: 404, error_code: "user_not_found", msg: "User not found" });
  }
  if (adminUser && req.method === "PUT") {
    if (!isService(req)) return send(res, 401, { code: 401, error_code: "no_authorization", msg: "service key required" });
    const { rows } = await pool.query("update auth.users set encrypted_password = coalesce($2, encrypted_password) where id=$1 returning *", [adminUser[1], body.password ?? null]);
    return rows[0] ? send(res, 200, userJson(rows[0])) : send(res, 404, { code: 404, error_code: "user_not_found", msg: "User not found" });
  }
  if (path === "/admin/users" && req.method === "GET") {
    if (!isService(req)) return send(res, 401, { code: 401, error_code: "no_authorization", msg: "service key required" });
    const per = Math.min(1000, Number(url.searchParams.get("per_page") || 50));
    const page = Math.max(1, Number(url.searchParams.get("page") || 1));
    const { rows } = await pool.query("select * from auth.users order by email limit $1 offset $2", [per, (page - 1) * per]);
    return send(res, 200, { users: rows.map(userJson), aud: "authenticated" });
  }
  // Admin: criar usuário sem senha e gerar link de acesso (auth.admin.createUser / generateLink)
  if (path === "/admin/users" && req.method === "POST") {
    if (!isService(req)) return send(res, 401, { code: 401, error_code: "no_authorization", msg: "service key required" });
    const exists = await pool.query("select 1 from auth.users where email=$1", [body.email]);
    if (exists.rowCount) return send(res, 422, { code: 422, error_code: "email_exists", msg: "A user with this email address has already been registered" });
    const { rows } = await pool.query("insert into auth.users (email, raw_user_meta_data, encrypted_password) values ($1,$2,$3) returning *", [body.email, body.user_metadata || {}, body.password || null]);
    return send(res, 200, userJson(rows[0]));
  }
  if (path === "/admin/generate_link" && req.method === "POST") {
    if (!isService(req)) return send(res, 401, { code: 401, error_code: "no_authorization", msg: "service key required" });
    const { rows } = await pool.query("select * from auth.users where email=$1", [body.email]);
    if (!rows[0]) return send(res, 404, { code: 404, error_code: "user_not_found", msg: "User not found" });
    const hashed = crypto.randomBytes(20).toString("hex");
    linkTokens.set(hashed, rows[0].id);
    return send(res, 200, { ...userJson(rows[0]), action_link: `http://localhost:54321/auth/v1/verify?token=${hashed}&type=${body.type}`, email_otp: "000000", hashed_token: hashed, redirect_to: body.redirect_to ?? null, verification_type: body.type });
  }
  if (path === "/verify" && req.method === "POST") {
    const id = linkTokens.get(body.token_hash);
    if (!id) return send(res, 403, { code: 403, error_code: "otp_expired", msg: "Email link is invalid or has expired" });
    linkTokens.delete(body.token_hash);
    const { rows } = await pool.query("select * from auth.users where id=$1", [id]);
    return send(res, 200, session(rows[0]));
  }
  const claims = authUser(req);
  if (path === "/user" && req.method === "GET") {
    if (!claims) return send(res, 401, { code: 401, error_code: "bad_jwt", msg: "invalid JWT" });
    if (singleSession && claims.session_id && latestSid.get(claims.sub) !== claims.session_id) {
      return send(res, 403, { code: 403, error_code: "session_not_found", msg: "Session from session_id claim in JWT does not exist" });
    }
    const { rows } = await pool.query("select * from auth.users where id=$1", [claims.sub]);
    return rows[0] ? send(res, 200, userJson(rows[0])) : send(res, 403, { code: 403, error_code: "user_not_found", msg: "User not found" });
  }
  if (path === "/user" && req.method === "PUT") {
    if (!claims) return send(res, 401, { code: 401, msg: "invalid JWT" });
    if (body.password) await pool.query("update auth.users set encrypted_password=$1 where id=$2", [body.password, claims.sub]);
    const { rows } = await pool.query("select * from auth.users where id=$1", [claims.sub]);
    return send(res, 200, userJson(rows[0]));
  }
  if (path === "/logout") return send(res, 204);
  if (path === "/recover") return send(res, 200, {});
  return send(res, 404, { msg: `auth: ${req.method} ${path} não implementado no shim` });
}

// ---------- REST (subconjunto do PostgREST) ----------
const ident = (s) => {
  if (!/^[a-z_]+$/.test(s)) throw Object.assign(new Error(`identificador inválido: ${s}`), { code: "SHIM" });
  return `"${s}"`;
};
// Coluna ou caminho JSON simples (col->>chave), como o PostgREST aceita nos filtros
const colRef = (s) => { const m = /^([a-z_]+)->>([a-z_]+)$/.exec(s); return m ? `"${m[1]}"->>'${m[2]}'` : ident(s); };
const OPS = { eq: "=", gte: ">=", lte: "<=", gt: ">", lt: "<", neq: "<>" };

/** Divide por vírgulas fora de parênteses. */
function splitTop(str) {
  const parts = [];
  let depth = 0, cur = "";
  for (const ch of str) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) { parts.push(cur); cur = ""; } else cur += ch;
  }
  if (cur) parts.push(cur);
  return parts.map((x) => x.trim()).filter(Boolean);
}

/** Uma condição de filtro do PostgREST -> SQL com parâmetro. */
function cond(col, op, val, params) {
  if (op === "in") {
    params.push(val.replace(/^\(|\)$/g, "").split(",").map((x) => x.replace(/^"|"$/g, "")));
    return `${colRef(col)}::text = any($${params.length})`;
  }
  if (op === "is") {
    if (!["null", "true", "false"].includes(val)) throw Object.assign(new Error(`is.${val}`), { code: "SHIM" });
    return `${colRef(col)} is ${val}`;
  }
  if (op === "ilike" || op === "like") {
    params.push(val.replace(/\*/g, "%"));
    return `${colRef(col)}::text ${op} $${params.length}`;
  }
  if (!OPS[op]) throw Object.assign(new Error(`operador não suportado: ${op}`), { code: "SHIM" });
  params.push(val);
  return `${colRef(col)} ${OPS[op]} $${params.length}`;
}

/** Relação entre duas tabelas pelo catálogo de chaves estrangeiras (como o PostgREST faz). */
const fkCache = new Map();
async function fkBetween(table, other) {
  const key = `${table}>${other}`;
  if (fkCache.has(key)) return fkCache.get(key);
  const q = `select a.attname from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
             where c.contype = 'f' and c.conrelid = $1::regclass and c.confrelid = $2::regclass limit 1`;
  let r = await pool.query(q, [`public.${table}`, `public.${other}`]);
  let out;
  if (r.rows[0]) out = { kind: "one", column: r.rows[0].attname };
  else {
    r = await pool.query(q, [`public.${other}`, `public.${table}`]);
    if (!r.rows[0]) throw Object.assign(new Error(`sem relação entre ${table} e ${other}`), { code: "SHIM" });
    out = { kind: "many", column: r.rows[0].attname };
  }
  fkCache.set(key, out);
  return out;
}

// ---------- RPC (funções do banco) ----------
// Igual ao Supabase: a API devolve no máximo 1000 linhas por requisição ("Max rows"), mesmo que
// a consulta peça mais. Somas e exportações precisam ler página por página.
const MAX_ROWS = Number(process.env.SHIM_MAX_ROWS ?? 1000);
function capRows(limit) {
  const asked = / limit (\d+)/.exec(limit);
  const offset = / offset (\d+)/.exec(limit);
  const n = asked ? Math.min(Number(asked[1]), MAX_ROWS) : MAX_ROWS;
  return ` limit ${n}${offset ? ` offset ${offset[1]}` : ""}`;
}

async function rpc(req, res, url) {
  const fn = url.pathname.replace("/rest/v1/rpc/", "");
  ident(fn);
  const claims = authUser(req);
  const role = isService(req) ? "service_role" : claims ? "authenticated" : "anon";
  const body = req.method === "POST" ? await readBody(req) : Object.fromEntries(url.searchParams);
  const meta = (await pool.query(`select p.proretset, p.prorettype::regtype::text as rt from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = $1 limit 1`, [fn])).rows[0];
  if (!meta) return send(res, 404, { code: "PGRST202", message: `Could not find the function public.${fn}`, details: null, hint: null });
  const keys = Object.keys(body);
  // Parâmetros do tipo array do Postgres (ex.: text[]) recebem o array do JS; os demais objetos vão como JSON (jsonb).
  const argTypes = (await pool.query(`select unnest(p.proargnames) as name, unnest(p.proargtypes::regtype[]::text[]) as type from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = $1`, [fn])).rows;
  const isPgArray = (k) => argTypes.some((a) => a.name === k && a.type.endsWith("[]"));
  const vals = keys.map((k) => (Array.isArray(body[k]) && isPgArray(k) ? body[k] : body[k] !== null && typeof body[k] === "object" ? JSON.stringify(body[k]) : body[k]));
  const args = keys.map((k, i) => `${ident(k)} => $${i + 1}`).join(", ");
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query(`set local role ${role}`);
    await client.query("select set_config('request.jwt.claim.sub', $1, true)", [claims?.sub ?? ""]);
    let out;
    if (meta.proretset) out = (await client.query(`select * from public.${ident(fn)}(${args})`, vals)).rows.slice(0, MAX_ROWS);
    else {
      const r = (await client.query(`select public.${ident(fn)}(${args}) as r`, vals)).rows[0].r;
      out = meta.rt === "void" ? null : r;
    }
    await client.query("commit");
    log("RPC", fn, JSON.stringify(body).slice(0, 120));
    return send(res, 200, out);
  } catch (e) {
    await client.query("rollback").catch(() => {});
    log("ERR", "RPC", fn, e.code, e.message);
    const status = e.code === "42501" ? (claims ? 403 : 401) : e.code === "SHIM" ? 500 : 400;
    return send(res, status, { code: e.code, message: e.message, details: e.detail ?? null, hint: e.hint ?? null });
  } finally {
    client.release();
  }
}

function parseSelect(sel) {
  const cols = [];
  const embeds = [];
  // divide por vírgulas fora de parênteses: "id, plans(a, b)" -> ["id", "plans(a, b)"]
  const parts = [];
  let depth = 0, cur = "";
  for (const ch of sel || "*") {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) { parts.push(cur); cur = ""; } else cur += ch;
  }
  parts.push(cur);
  for (const part of parts.map((x) => x.trim()).filter(Boolean)) {
    const m = part.match(/^([a-z_]+)\((.*)\)$/s);
    if (m) embeds.push(m[1]);
    else cols.push(part);
  }
  return { cols, embeds };
}

async function rest(req, res, url) {
  const table = url.pathname.replace("/rest/v1/", "");
  ident(table);
  const claims = authUser(req);
  const role = isService(req) ? "service_role" : claims ? "authenticated" : "anon";
  const params = [];
  const where = [];
  let order = "";
  let limit = "";
  let select = "*";
  for (const [k, v] of url.searchParams) {
    if (k === "select") select = v;
    else if (k === "order") {
      order = " order by " + v.split(",").map((o) => { const [c, dir] = o.split("."); return `${ident(c)} ${dir === "desc" ? "desc" : "asc"}`; }).join(", ");
    } else if (k === "limit") limit = ` limit ${parseInt(v, 10)}${limit.includes(" offset ") ? limit.slice(limit.indexOf(" offset ")) : ""}`;
    else if (k === "offset") limit = `${limit.split(" offset ")[0]} offset ${parseInt(v, 10)}`;
    else if (k === "columns") continue;
    else if (k === "or") {
      const conds = splitTop(v.replace(/^\(|\)$/g, "")).map((c) => {
        const [col, op, ...r] = c.split(".");
        return cond(col, op, r.join("."), params);
      });
      where.push(`(${conds.join(" or ")})`);
    } else if (v.startsWith("not.")) {
      // Negação do PostgREST (ex.: deleted_at=not.is.null)
      const [op, ...rest] = v.slice(4).split(".");
      where.push(`not (${cond(k, op, rest.join("."), params)})`);
    } else {
      const [op, ...rest] = v.split(".");
      where.push(cond(k, op, rest.join("."), params));
    }
  }
  const whereSql = where.length ? ` where ${where.join(" and ")}` : "";
  const { cols, embeds } = parseSelect(select);
  const embedSql = [];
  for (const e of embeds) {
    ident(e);
    const fk = await fkBetween(table, e);
    if (fk.kind === "one") embedSql.push(`(select row_to_json(x) from public.${ident(e)} x where x.id = t.${ident(fk.column)}) as ${ident(e)}`);
    else embedSql.push(`(select coalesce(json_agg(row_to_json(x)), '[]'::json) from public.${ident(e)} x where x.${ident(fk.column)} = t.id) as ${ident(e)}`);
  }
  const projection = [cols.includes("*") || cols.length === 0 ? "t.*" : cols.map((c) => `t.${ident(c)}`).join(", "), ...embedSql].join(", ");
  const prefer = req.headers.prefer || "";
  const wantsObject = (req.headers.accept || "").includes("vnd.pgrst.object");
  // Igual ao PostgREST: sem "return=representation" a escrita usa "RETURNING 1" e, por isso,
  // não exige permissão de leitura da linha gravada (só a regra de inserção/alteração).
  const wantsRows = wantsObject || /return=representation/.test(prefer);

  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query(`set local role ${role}`);
    await client.query("select set_config('request.jwt.claim.sub', $1, true)", [claims?.sub ?? ""]);
    let rows;
    let count = null;
    if (req.method === "GET" || req.method === "HEAD") {
      if (/count=exact/.test(prefer)) {
        count = Number((await client.query(`select count(*) from public.${ident(table)} t${whereSql}`, params)).rows[0].count);
      }
      if (req.method === "GET") rows = (await client.query(`select ${projection} from public.${ident(table)} t${whereSql}${order}${capRows(limit)}`, params)).rows;
    } else if (req.method === "POST") {
      const body = await readBody(req);
      const items = Array.isArray(body) ? body : [body];
      rows = [];
      for (const item of items) {
        const keys = Object.keys(item);
        const vals = keys.map((k) => jsonArr(item[k]));
        const insert = `insert into public.${ident(table)} (${keys.map(ident).join(",")}) values (${keys.map((_, i) => `$${i + 1}`).join(",")})`;
        if (wantsRows) rows.push(...(await client.query(`with t as (${insert} returning *) select ${projection} from t`, vals)).rows);
        else rows.push(...(await client.query(`${insert} returning 1 as ok`, vals)).rows);
      }
    } else if (req.method === "PATCH") {
      const body = await readBody(req);
      const keys = Object.keys(body);
      const sets = keys.map((k, i) => `${ident(k)} = $${params.length + i + 1}`).join(", ");
      const update = `update public.${ident(table)} t set ${sets}${whereSql}`;
      const values = [...params, ...keys.map((k) => jsonArr(body[k]))];
      rows = wantsRows
        ? (await client.query(`with t as (${update} returning *) select ${projection} from t`, values)).rows
        : (await client.query(`${update} returning 1 as ok`, values)).rows;
    } else if (req.method === "DELETE") {
      rows = wantsRows
        ? (await client.query(`with t as (delete from public.${ident(table)} t${whereSql} returning *) select ${projection} from t`, params)).rows
        : (await client.query(`delete from public.${ident(table)} t${whereSql} returning 1 as ok`, params)).rows;
    }
    await client.query("commit");
    log(req.method, table, url.search, rows?.length);
    const headers = count !== null ? { "Content-Range": `0-${Math.max(0, (rows?.length ?? 1) - 1)}/${count}` } : {};
    if (req.method === "HEAD") return send(res, 200, undefined, headers);
    if (wantsObject) {
      if (rows.length !== 1) return send(res, 406, { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned", details: `${rows.length} rows`, hint: null });
      return send(res, 200, rows[0], headers);
    }
    if (req.method !== "GET" && !/return=representation/.test(prefer)) return send(res, 204, undefined, headers);
    return send(res, 200, rows, headers);
  } catch (e) {
    await client.query("rollback").catch(() => {});
    log("ERR", req.method, table, e.code, e.message);
    const status = e.code === "42501" ? (claims ? 403 : 401) : e.code === "SHIM" ? 500 : 400;
    return send(res, status, { code: e.code, message: e.message, details: e.detail ?? null, hint: e.hint ?? null });
  } finally {
    client.release();
  }
}

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, `http://localhost:${PORT}`);
    // Contagem de chamadas por tela (medição de desempenho; só com COUNT_LOG definido)
    if (process.env.COUNT_LOG && req.method !== "OPTIONS") fs.appendFileSync(process.env.COUNT_LOG, `REQ ${req.method} ${url.pathname}\n`);
    // CORS, como no Supabase real
    res.setHeader("Access-Control-Allow-Origin", req.headers.origin || "*");
    res.setHeader("Access-Control-Allow-Headers", req.headers["access-control-request-headers"] || "*");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS,HEAD");
    if (req.method === "OPTIONS") return res.writeHead(204).end();
    if (url.pathname === "/__single") {
      singleSession = url.searchParams.get("on") === "1";
      return send(res, 200, { singleSession });
    }
    try {
      if (url.pathname.startsWith("/auth/v1")) return await auth(req, res, url);
      if (url.pathname.startsWith("/rest/v1/rpc/")) return await rpc(req, res, url);
      if (url.pathname.startsWith("/rest/v1/")) return await rest(req, res, url);
      if (url.pathname.startsWith("/storage/v1/")) return await storage(req, res, url);
      send(res, 404, { msg: "not found" });
    } catch (e) {
      console.error("shim error", e);
      send(res, 500, { message: String(e.message) });
    }
  })
  .listen(PORT, () => console.log(`supabase shim on :${PORT}`));
