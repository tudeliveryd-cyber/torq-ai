import "server-only";
import { cookies, headers } from "next/headers";
import { LOCALE_COOKIE, isLocale, localeFromAcceptLanguage, type Locale } from "./config";
import { pt } from "./dictionaries/pt";
import { es } from "./dictionaries/es";

const dictionaries = { pt, es } as const;

export async function getLocale(): Promise<Locale> {
  const cookieValue = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isLocale(cookieValue)) return cookieValue;
  return localeFromAcceptLanguage((await headers()).get("accept-language"));
}

export async function getDictionary() {
  const locale = await getLocale();
  return { locale, t: dictionaries[locale] };
}
