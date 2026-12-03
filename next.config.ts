import { existsSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";
import { ES_ALIASES } from "./lib/paths";

const isDev = process.env.NODE_ENV !== "production";
const supabase = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "");
const supabaseWs = supabase.replace(/^http/, "ws");

// Política de conteúdo: o navegador só carrega código do próprio site e só conversa com o
// próprio site e com o Supabase (a OpenAI é chamada apenas pelo servidor).
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com${isDev ? " 'unsafe-eval'" : ""}`,
  // Verificação anti-robôs (Cloudflare Turnstile), usada no cadastro e no contato quando configurada
  "frame-src https://challenges.cloudflare.com",
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${supabase}`.trim(),
  `media-src 'self' blob: ${supabase}`.trim(),
  "font-src 'self' data:",
  `connect-src 'self' ${supabase} ${supabaseWs} https://challenges.cloudflare.com`.trim(),
  "worker-src 'self'",
  "manifest-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "object-src 'none'",
  ...(isDev || !supabase.startsWith("https:") ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]),
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Fontes e logotipo dos PDFs e da imagem de compartilhamento lidos do disco pelo servidor
  outputFileTracingIncludes: {
    // pdfkit carrega as fontes padrão (Helvetica etc.) por require dinâmico: sem incluir a pasta,
    // a Vercel não as copia para o pacote e todo PDF falha com "Cannot load the standard font"
    "/api/reports/[conversationId]": ["./lib/pdf/fonts/**", "./lib/pdf/brand/**", "./node_modules/pdfkit/js/standard-fonts/**", "./node_modules/pdfkit/js/data/**"],
    "/api/oficina/os/[id]/pdf": ["./lib/pdf/fonts/**", "./lib/pdf/brand/**", "./node_modules/pdfkit/js/standard-fonts/**", "./node_modules/pdfkit/js/data/**"],
    "/opengraph-image": ["./lib/pdf/fonts/**", "./lib/pdf/brand/**"],
    "/propuesta/[token]/pdf": ["./lib/pdf/fonts/**", "./lib/pdf/brand/**", "./node_modules/pdfkit/js/standard-fonts/**", "./node_modules/pdfkit/js/data/**"],
    "/comercial/personalizados/[id]/pdf": ["./lib/pdf/fonts/**", "./lib/pdf/brand/**", "./node_modules/pdfkit/js/standard-fonts/**", "./node_modules/pdfkit/js/data/**"],
  },
  serverExternalPackages: ["@react-pdf/renderer", "pdfkit"],
  images: { formats: ["image/avif", "image/webp"] },
  env: {
    // Foto real da página inicial: só é pedida ao navegador se o arquivo existir em public/images
    NEXT_PUBLIC_HERO_PHOTO: existsSync(path.join(process.cwd(), "public", "images", "hero-engine.jpg")) ? "1" : "",
  },
  // Título e descrição da página sempre no <head>, antes do conteúdo (sem envio em etapas)
  htmlLimitedBots: /.*/,
  // Endereços em espanhol (apelidos das páginas em português; os dois funcionam)
  async rewrites() {
    return ES_ALIASES.map(([source, destination]) => ({ source, destination }));
  },
  async headers() {
    return [
      { source: "/(.*)", headers: securityHeaders },
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }, { key: "Content-Type", value: "application/javascript; charset=utf-8" }] },
    ];
  },
};

export default nextConfig;
