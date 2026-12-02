import type { MetadataRoute } from "next";
import { NextResponse } from "next/server";
import { getDictionary } from "@/lib/i18n/server";

// Manifest do TORQ AI como rota comum (e não app/manifest.ts): assim cada área pode ter o seu
// (o Painel Araújo Tech usa /icons/araujo/manifest.webmanifest) e o link sai certo já no HTML.
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await manifest(), { headers: { "content-type": "application/manifest+json; charset=utf-8" } });
}

async function manifest(): Promise<MetadataRoute.Manifest> {
  const { t, locale } = await getDictionary();
  return {
    id: "/painel",
    name: "TORQ AI",
    short_name: "TORQ AI",
    description: t.meta.description,
    lang: locale === "pt" ? "pt-BR" : "es",
    start_url: "/painel",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0B0414",
    theme_color: "#0B0414",
    categories: ["productivity", "utilities", "business"],
    icons: [
      { src: "/icons/v2/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/v2/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/v2/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: t.app.nav.assistant, url: "/assistente", icons: [{ src: "/icons/v2/icon-192.png", sizes: "192x192" }] },
      { name: t.app.nav.garage, url: "/garagem", icons: [{ src: "/icons/v2/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
