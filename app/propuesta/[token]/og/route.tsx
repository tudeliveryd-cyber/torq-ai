import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { localize } from "@/lib/proposal";
import { versionByToken, versionI18n } from "@/lib/proposal-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Prévia do link da proposta no WhatsApp: "Presupuesto" (ES) ou "Orçamento" (PT), projeto, cliente e logo do cliente. Sem valores. */
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const pt = new URL(req.url).searchParams.get("lang") === "pt";
  const v = await versionByToken(token).catch(() => null);
  const ok = v && !v.deleted;
  const { adminClient } = await import("@/lib/supabase/admin");
  const admin = adminClient();
  let snap = ok ? v.snapshot : null;
  if (ok && pt && snap) {
    const i18n = await versionI18n(admin, v.request_id, v.version, snap).catch(() => null);
    snap = localize(i18n ? { ...snap, i18n } : snap, "pt");
  }
  let clientLogo: string | null = null;
  if (snap?.client_logo && admin) {
    const { data } = await admin.storage.from("sales-custom").download(snap.client_logo).catch(() => ({ data: null }));
    if (data) clientLogo = `data:image/${snap.client_logo.endsWith(".png") ? "png" : "jpeg"};base64,${Buffer.from(await data.arrayBuffer()).toString("base64")}`;
  }
  const dir = path.join(process.cwd(), "lib", "pdf", "fonts");
  const [archivo, inter, logo] = await Promise.all([
    readFile(path.join(dir, "archivo-latin-700-normal.woff")),
    readFile(path.join(dir, "inter-latin-400-normal.woff")),
    readFile(path.join(process.cwd(), "lib", "pdf", "brand", "araujo-tech-logo-branco.png")),
  ]);
  const title = snap ? snap.project_name || `${pt ? "Sistema para" : "Sistema para"} ${snap.business_name}` : "";
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "linear-gradient(135deg, #0B0414 0%, #2A0B47 100%)", borderBottom: "10px solid #FFC21A", padding: "60px 80px", color: "#FFFFFF", fontFamily: "Inter" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <img src={`data:image/png;base64,${logo.toString("base64")}`} height={86} alt="" />
          <div style={{ display: "flex", fontSize: 24, letterSpacing: 6, color: "rgba(255,255,255,0.7)" }}>{pt ? "PROPOSTA COMERCIAL" : "PROPUESTA COMERCIAL"}</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 40 }}>
          <div style={{ display: "flex", flexDirection: "column", flex: 1, gap: 12 }}>
            <div style={{ fontFamily: "Archivo", fontSize: 96, lineHeight: 1, color: "#FFC21A" }}>{pt ? "Orçamento" : "Presupuesto"}</div>
            {title && <div style={{ fontFamily: "Archivo", fontSize: 44, lineHeight: 1.1, maxWidth: 820 }}>{title.length > 70 ? `${title.slice(0, 68)}…` : title}</div>}
            {snap && <div style={{ fontSize: 30, color: "rgba(255,255,255,0.75)" }}>{snap.business_name}</div>}
          </div>
          {clientLogo && <img src={clientLogo} width={200} height={200} alt="" style={{ background: "#FFFFFF", borderRadius: 28, padding: 14, objectFit: "contain" }} />}
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <div style={{ display: "flex", fontSize: 28, background: "#7C1FD6", borderRadius: 16, padding: "16px 28px" }}>{pt ? "Ver, baixar o PDF e aprovar" : "Ver, descargar el PDF y aprobar"}</div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      headers: { "Cache-Control": "public, max-age=600", "X-Robots-Tag": "noindex" },
      fonts: [
        { name: "Archivo", data: archivo, weight: 700, style: "normal" },
        { name: "Inter", data: inter, weight: 400, style: "normal" },
      ],
    },
  );
}
