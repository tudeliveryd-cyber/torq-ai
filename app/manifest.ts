import type { MetadataRoute } from "next";
import { getDictionary } from "@/lib/i18n/server";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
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
    background_color: "#24093F",
    theme_color: "#17191D",
    categories: ["productivity", "utilities", "business"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: t.app.nav.assistant, url: "/assistente", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: t.app.nav.garage, url: "/garagem", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
