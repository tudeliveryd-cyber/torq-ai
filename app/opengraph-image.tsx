import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { getDictionary } from "@/lib/i18n/server";

export const runtime = "nodejs";
export const alt = "TORQ AI";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OgImage() {
  const { t } = await getDictionary();
  const dir = path.join(process.cwd(), "lib", "pdf", "fonts");
  const [archivo, inter, logo] = await Promise.all([
    readFile(path.join(dir, "archivo-latin-700-normal.woff")),
    readFile(path.join(dir, "inter-latin-400-normal.woff")),
    readFile(path.join(process.cwd(), "lib", "pdf", "brand", "torq-ai-v2-logo-og.png")),
  ]);
  const logoSrc = `data:image/png;base64,${logo.toString("base64")}`;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", gap: 44, background: "radial-gradient(circle at 100% 100%, #3A0C63 0%, #0B0414 55%)", padding: "0 84px", color: "#FFFFFF", fontFamily: "Inter" }}>
        <img src={logoSrc} width={594} height={180} alt="" />
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ fontFamily: "Archivo", fontSize: 58, lineHeight: 1.08, maxWidth: 980 }}>{t.hero.title}</div>
          <div style={{ fontSize: 28, color: "rgba(255,255,255,0.65)" }}>{t.footer.tagline}</div>
          <div style={{ display: "flex", height: 6, width: 140, background: "#FFC21A", borderRadius: 3 }} />
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Archivo", data: archivo, weight: 700, style: "normal" },
        { name: "Inter", data: inter, weight: 400, style: "normal" },
      ],
    },
  );
}
