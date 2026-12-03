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
