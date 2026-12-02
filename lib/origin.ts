import "server-only";
import { headers } from "next/headers";

/** Endereço dos links enviados ao cliente: na produção, o domínio principal (torqaiassist.com); fora dela, o endereço em uso. */
export async function publicOrigin() {
  // Aberto pelo endereço da Araújo Tech: os links (vendedor, orçamento) saem com ele
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (host && (host === "araujotechsistemas.com" || host.endsWith(".araujotechsistemas.com"))) return `https://${host}`;
  if (process.env.VERCEL_ENV === "production" && process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  return requestOrigin();
}

async function requestOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") || host?.startsWith("127.") ? "http" : "https");
  return host ? `${proto}://${host}` : "";
}
