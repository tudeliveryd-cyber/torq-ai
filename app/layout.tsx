import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/archivo";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "./globals.css";
import { getDictionary } from "@/lib/i18n/server";
import { PwaRegister } from "@/components/pwa-register";
import { SplashScreen } from "@/components/brand/loading-screen";
import { siteUrl } from "@/lib/env";
import { SafeAnalytics } from "@/components/analytics";

export async function generateMetadata(): Promise<Metadata> {
  const { t, locale } = await getDictionary();
  return {
    metadataBase: new URL(siteUrl()),
    title: { default: t.meta.title, template: "%s · TORQ AI" },
    description: t.meta.description,
    applicationName: "TORQ AI",
    manifest: "/manifest.webmanifest",
    appleWebApp: { capable: true, title: "TORQ AI", statusBarStyle: "black-translucent" },
    formatDetection: { telephone: false },
    twitter: { card: "summary_large_image", title: t.meta.title, description: t.meta.description },
    openGraph: {
      title: t.meta.title,
      description: t.meta.description,
      siteName: "TORQ AI",
      locale: locale === "pt" ? "pt_BR" : "es_PY",
      type: "website",
    },
  };
}

export const viewport: Viewport = {
  themeColor: "#0B0414",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { locale } = await getDictionary();
  return (
    <html lang={locale === "pt" ? "pt-BR" : "es"}>
      <body>
        <SplashScreen />
        {children}
        <PwaRegister />
        {/* Métricas de visitas (Vercel Web Analytics): só na produção, sem cookies. Ativar em Vercel > Analytics. */}
        {process.env.VERCEL_ENV === "production" && <SafeAnalytics />}
      </body>
    </html>
  );
}
