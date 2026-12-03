import { NextResponse, type NextRequest } from "next/server";
import { requireSales } from "@/lib/sales-auth";
import { buildSnapshot, proposalCode, type ProposalSnapshot } from "@/lib/proposal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** PDF para a equipe: ?v=N mostra a versão enviada (congelada); sem v, a prévia do rascunho (marca d'água). */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const { supabase } = await requireSales(`/comercial/personalizados/${id}`);
  const v = Number(req.nextUrl.searchParams.get("v"));
  let snap: ProposalSnapshot | null = null;
  let decided: { name: string | null; doc: string | null; at: string | null } | null = null;
  if (Number.isInteger(v) && v > 0) {
    const { data } = await supabase.from("sales_proposal_versions").select("snapshot, decision, decided_name, decided_doc, decided_at").eq("request_id", id).eq("version", v).maybeSingle();
    if (data) {
      snap = data.snapshot as ProposalSnapshot;
      if (req.nextUrl.searchParams.get("lang") === "pt") {
        const { versionI18n } = await import("@/lib/proposal-server");
        const { adminClient } = await import("@/lib/supabase/admin");
        const i18n = await versionI18n(adminClient(), id, v, snap).catch(() => null);
        if (i18n) snap = { ...snap, i18n };
      }
      if (data.decision === "approved") decided = { name: data.decided_name, doc: data.decided_doc, at: data.decided_at };
    }
  } else {
    const { data: r } = await supabase.from("sales_custom_requests").select("*").eq("id", id).maybeSingle();
    if (r) {
      snap = buildSnapshot(r, Number(r.current_version ?? 0) + 1, [], new Date(Date.now() + (Number(r.valid_days) || 15) * 864e5).toISOString());
      const { currentLogo } = await import("@/lib/proposal-server");
      snap.client_logo = await currentLogo(supabase, id).catch(() => null);
    }
  }
  if (!snap) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const { renderProposal } = await import("@/lib/pdf/proposal-document");
  const lang = req.nextUrl.searchParams.get("lang") === "pt" ? "pt" : "es";
  const { logoForPdf } = await import("@/lib/proposal-server");
  const logo = await logoForPdf(supabase, snap.client_logo).catch(() => null);
  const buf = await renderProposal(snap, { draft: !(v > 0), decided, lang, logo });
  const name = `${lang === "pt" ? "Proposta" : "Propuesta"}-${proposalCode(snap.no, snap.created_at)}-v${snap.version}${v > 0 ? "" : "-borrador"}.pdf`;
  return new NextResponse(new Uint8Array(buf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${name}"`, "Cache-Control": "private, no-store" } });
}
