import type { Locale } from "@/lib/i18n/config";

const tag = (locale: Locale) => (locale === "pt" ? "pt-BR" : "es-PY");
const TZ = "America/Asuncion";

export function formatDate(value: string | Date, locale: Locale, timeZone = TZ) {
  return new Intl.DateTimeFormat(tag(locale), { day: "2-digit", month: "short", year: "numeric", timeZone }).format(new Date(value));
}

export function formatDateTime(value: string | Date, locale: Locale) {
  return new Intl.DateTimeFormat(tag(locale), {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: TZ,
  }).format(new Date(value));
}

/** "há 5 min", "ontem", ou a data, conforme a distância. */
export function formatRelative(value: string | Date, locale: Locale, now = new Date()) {
  const date = new Date(value);
  const diff = (date.getTime() - now.getTime()) / 1000;
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat(tag(locale), { numeric: "auto" });
  if (abs < 60) return rtf.format(Math.round(diff), "second");
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  if (abs < 86400 * 7) return rtf.format(Math.round(diff / 86400), "day");
  return formatDate(date, locale);
}
