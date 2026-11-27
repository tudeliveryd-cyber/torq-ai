"use server";

import { cookies } from "next/headers";
import { LOCALE_COOKIE, isLocale } from "@/lib/i18n/config";

/**
 * Quando o sistema fica num subdomínio do site (ex.: torqai.com e app.torqai.com),
 * o idioma é gravado no domínio principal para valer nos dois endereços.
 */
function sharedDomain() {
  try {
    const site = new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "").hostname.replace(/^www\./, "");
    const app = new URL(process.env.NEXT_PUBLIC_APP_URL ?? "").hostname;
    if (site && app !== site && app.endsWith(`.${site}`)) return site;
  } catch {
    /* sem endereços configurados */
  }
  return undefined;
}

export async function setLocale(locale: string) {
  if (!isLocale(locale)) return;
  (await cookies()).set(LOCALE_COOKIE, locale, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    domain: sharedDomain(),
  });
}
