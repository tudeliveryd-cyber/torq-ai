import "server-only";
import { createSign } from "node:crypto";
import type { Connector, FoundClient } from "./types";

/*
 * Conector da Central Araújo Tech (Firebase / Firestore, projeto dos catálogos).
 * Lê a coleção `billing` (clientes de Vitrix, Guía, Agenda, Caixa, Púlpito, Igrejas) e os planos em `platform/config`.
 * Usa uma conta de serviço do Firebase guardada na Vercel em FIREBASE_SERVICE_ACCOUNT (o JSON, ou o JSON em base64).
 * Só leitura nesta etapa.
 */

const SYS_TO_CONNECTOR: Record<string, Connector> = { catalogo: "vitrix", guia: "guia", agenda: "agenda", caja: "caixa", pulpito: "pulpito", iglesia: "igreja", otro: "outro" };

interface ServiceAccount { project_id: string; client_email: string; private_key: string }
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
let cached: { token: string; exp: number } | null = null;
async function accessToken(sa: ServiceAccount) {
  if (cached && cached.exp > Date.now() + 60_000) return cached.token;
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const body = b64url(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/datastore", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const sig = createSign("RSA-SHA256").update(`${head}.${body}`).sign(sa.private_key.replace(/\\n/g, "\n"));
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${body}.${b64url(sig)}` }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Firebase recusou a chave (${res.status})`);
  const j = (await res.json()) as { access_token: string; expires_in: number };
  cached = { token: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  return j.access_token;
}

/** Valor tipado do Firestore → valor JS comum. */
type FsValue = Record<string, unknown>;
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
const fromFields = (f: Record<string, FsValue>) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, fromFs(v)]));

async function fsGet(sa: ServiceAccount, token: string, path: string) {
  const res = await fetch(`https://firestore.googleapis.com/v1/projects/${sa.project_id}/databases/(default)/documents/${path}`, { headers: { authorization: `Bearer ${token}` }, cache: "no-store" });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Firebase respondeu ${res.status}`);
  return res.json() as Promise<{ name?: string; fields?: Record<string, FsValue>; documents?: { name: string; fields?: Record<string, FsValue> }[]; nextPageToken?: string }>;
}

interface Plan { id?: string; n?: string; price?: number; per?: string }
interface BillingDoc { id: string; sys?: string; name?: string; plan?: string; contact?: string; wa?: string; city?: string; created?: string; due?: string; status?: string; lockPrice?: number; ex?: boolean }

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
  };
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
  return out;
}
