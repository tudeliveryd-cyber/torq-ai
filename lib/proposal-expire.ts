import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Propostas enviadas cuja validade passou sem resposta viram "Expirada" (com registro no histórico). */
export async function expireDue(db: SupabaseClient) {
  const { data } = await db.from("sales_custom_requests").select("id, current_version").in("status", ["sent", "viewed"]).lt("share_expires_at", new Date().toISOString()).is("client_decision", null).limit(100);
  for (const r of (data ?? []) as { id: string; current_version: number | null }[]) {
    const { data: ok } = await db.from("sales_custom_requests").update({ status: "expired" }).eq("id", r.id).in("status", ["sent", "viewed"]).select("id").maybeSingle();
    if (ok) await db.from("sales_proposal_events").insert({ request_id: r.id, version: r.current_version, kind: "expired", actor: "Sistema", detail: "Validade da proposta acabou sem resposta" });
  }
}
