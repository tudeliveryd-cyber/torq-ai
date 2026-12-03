import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import type { ProposalSnapshot } from "@/lib/proposal";

/* Link público da proposta: acha a versão enviada pelo código do link (guardado só como hash) e registra visualizações.
   Usa a chave do servidor, mas só devolve o conteúdo congelado da versão (sem custos internos). */

export const hashShare = (raw: string) => createHash("sha256").update(raw).digest("hex");

export interface PublicVersion {
  id: string; request_id: string; version: number; snapshot: ProposalSnapshot; total: number; expires_at: string | null;
  decision: string | null; decided_at: string | null; decided_name: string | null; decided_comment: string | null;
  latest: number; deleted: boolean; expired: boolean;
}

export async function versionByToken(token: string): Promise<PublicVersion | null> {
  if (!token || token.length < 20 || token.length > 100 || !/^[A-Za-z0-9_-]+$/.test(token)) return null;
  const { adminClient } = await import("@/lib/supabase/admin");
  const admin = adminClient();
  if (!admin) return null;
  const { data: v } = await admin.from("sales_proposal_versions")
    .select("id, request_id, version, snapshot, total, expires_at, decision, decided_at, decided_name, decided_comment")
    .eq("share_hash", hashShare(token)).maybeSingle();
  if (!v) return null;
  const { data: r } = await admin.from("sales_custom_requests").select("current_version, deleted_at").eq("id", v.request_id).maybeSingle();
  if (!r) return null;
  return {
    ...(v as Omit<PublicVersion, "latest" | "deleted" | "expired">),
    latest: Number(r.current_version ?? v.version),
    deleted: !!r.deleted_at,
    expired: !v.expires_at || new Date(v.expires_at).getTime() < Date.now(),
  };
}

/** Conta a visualização. Registra no histórico no máximo uma vez a cada 30 minutos. */
export async function recordView(v: PublicVersion) {
  const { adminClient } = await import("@/lib/supabase/admin");
  const admin = adminClient();
  if (!admin) return;
  const now = new Date().toISOString();
  const { data: cur } = await admin.from("sales_proposal_versions").select("views_count, first_viewed_at, last_viewed_at").eq("id", v.id).maybeSingle();
  const { data: req } = await admin.from("sales_custom_requests").select("views_count, first_viewed_at, status, current_version").eq("id", v.request_id).maybeSingle();
  if (!cur || !req) return;
  const recent = cur.last_viewed_at && Date.now() - new Date(cur.last_viewed_at).getTime() < 30 * 60e3;
  await admin.from("sales_proposal_versions").update({ views_count: (cur.views_count ?? 0) + 1, first_viewed_at: cur.first_viewed_at ?? now, last_viewed_at: now }).eq("id", v.id);
  const patch: Record<string, unknown> = { views_count: (req.views_count ?? 0) + 1, first_viewed_at: req.first_viewed_at ?? now, last_viewed_at: now };
  if (req.status === "sent" && v.version === req.current_version) patch.status = "viewed";
  await admin.from("sales_custom_requests").update(patch).eq("id", v.request_id);
  if (!recent) await admin.from("sales_proposal_events").insert({ request_id: v.request_id, version: v.version, kind: "viewed", actor: "Cliente", detail: cur.first_viewed_at ? "Abriu de novo" : "Primeira visualização" });
}

/** Logo do cliente: arquivos "logo-<data>.png" na pasta do pedido; o mais novo vale ("logo-<data>.none" = sem logo).
   Os antigos ficam guardados porque versões já enviadas podem usar. */
export async function currentLogo(db: SupabaseClient, id: string): Promise<string | null> {
  const { data } = await db.storage.from("sales-custom").list(id, { search: "logo-", limit: 50, sortBy: { column: "name", order: "desc" } });
  const last = (data ?? []).map((f) => f.name).filter((n) => /^logo-\d+\.(png|jpg|none)$/.test(n)).sort().reverse()[0];
  return last && !last.endsWith(".none") ? `${id}/${last}` : null;
}

/** Bytes do logo do cliente para o PDF (PNG ou JPG). */
export async function logoForPdf(db: SupabaseClient | null, path?: string | null): Promise<{ data: Buffer; format: "png" | "jpg" } | null> {
  if (!db || !path) return null;
  const { data } = await db.storage.from("sales-custom").download(path);
  if (!data) return null;
  return { data: Buffer.from(await data.arrayBuffer()), format: path.endsWith(".png") ? "png" : "jpg" };
}

/* Tradução ES/PT de uma versão enviada. Fica no armazenamento (a versão em si é congelada):
   "<pedido>/i18n-v<N>-job.json" = trabalho na OpenAI; "<pedido>/i18n-v<N>.json" = tradução pronta. */
type I18n = NonNullable<ProposalSnapshot["i18n"]>;
const i18nPath = (rid: string, n: number, job = false) => `${rid}/i18n-v${n}${job ? "-job" : ""}.json`;
async function readJson<T>(db: SupabaseClient, path: string): Promise<T | null> {
  const { data } = await db.storage.from("sales-custom").download(path);
  if (!data) return null;
  try { return JSON.parse(await data.text()) as T; } catch { return null; }
}
async function writeJson(db: SupabaseClient, path: string, value: unknown) {
  await db.storage.from("sales-custom").upload(path, Buffer.from(JSON.stringify(value)), { contentType: "application/json", upsert: false });
}

/** Começa a tradução da versão e espera um pouco por ela (roda depois da resposta ao vendedor). */
export async function translateVersion(db: SupabaseClient, rid: string, n: number, snap: ProposalSnapshot, userId: string, waitMs = 100_000) {
  const { proposalText } = await import("@/lib/proposal");
  const { startTranslation, fetchTranslation } = await import("@/lib/ai/proposal-translate");
  const job = await startTranslation(proposalText(snap), userId);
  if (!job) return;
  await writeJson(db, i18nPath(rid, n, true), { job });
  const end = Date.now() + waitMs;
  while (Date.now() < end) {
    await new Promise((r) => setTimeout(r, 4000));
    const out = await fetchTranslation(job);
    if (out === "failed") return;
    if (out) return writeJson(db, i18nPath(rid, n), out);
  }
}

/** Tradução da versão: pronta no armazenamento, ou confere o trabalho (se terminou, guarda). */
export async function versionI18n(db: SupabaseClient | null, rid: string, n: number, snap: ProposalSnapshot): Promise<I18n | null> {
  if (snap.i18n) return snap.i18n;
  if (!db) return null;
  const done = await readJson<I18n>(db, i18nPath(rid, n));
  if (done?.pt) return done;
  const j = await readJson<{ job: string }>(db, i18nPath(rid, n, true));
  if (!j?.job) return null;
  const { fetchTranslation } = await import("@/lib/ai/proposal-translate");
  const out = await fetchTranslation(j.job);
  if (!out || out === "failed") return null;
  await writeJson(db, i18nPath(rid, n), out);
  return out;
}

/** Situação da tradução para a equipe: pronta, traduzindo, falhou ou sem tradução. */
export async function translationStatus(db: SupabaseClient | null, rid: string, n: number, snap: ProposalSnapshot): Promise<"ready" | "pending" | "failed" | "none"> {
  if (!db) return "none";
  if (await versionI18n(db, rid, n, snap).catch(() => null)) return "ready";
  const j = await readJson<{ job: string }>(db, i18nPath(rid, n, true));
  if (!j?.job) return "none";
  const { fetchTranslation } = await import("@/lib/ai/proposal-translate");
  return (await fetchTranslation(j.job)) === "failed" ? "failed" : "pending";
}

/** Apaga o trabalho antigo para poder traduzir de novo. */
export async function resetTranslation(db: SupabaseClient, rid: string, n: number) {
  await db.storage.from("sales-custom").remove([i18nPath(rid, n, true), i18nPath(rid, n)]);
}
