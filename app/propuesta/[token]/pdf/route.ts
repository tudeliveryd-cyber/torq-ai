import { NextResponse } from "next/server";
import { logoForPdf, versionByToken, versionI18n } from "@/lib/proposal-server";
import { adminClient } from "@/lib/supabase/admin";
import { proposalCode } from "@/lib/proposal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** PDF público da proposta: só a versão do link (congelada), sem custos internos. */
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const v = await versionByToken(token);
  if (!v || v.deleted || (v.expired && !v.decision)) return NextResponse.json({ error: "not_found" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  const { renderProposal } = await import("@/lib/pdf/proposal-document");
  const lang = new URL(req.url).searchParams.get("lang") === "pt" ? "pt" : "es";
  const logo = await logoForPdf(adminClient(), v.snapshot.client_logo).catch(() => null);
  const i18n = lang === "pt" ? await versionI18n(adminClient(), v.request_id, v.version, v.snapshot).catch(() => null) : null;
  const buf = await renderProposal(i18n ? { ...v.snapshot, i18n } : v.snapshot, { lang, logo, decided: v.decision === "approved" ? { name: v.decided_name, doc: null, at: v.decided_at } : null });
  const name = `${lang === "pt" ? "Proposta" : "Propuesta"}-${proposalCode(v.snapshot.no, v.snapshot.created_at)}-v${v.version}.pdf`;
  return new NextResponse(new Uint8Array(buf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${name}"`, "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" } });
}
