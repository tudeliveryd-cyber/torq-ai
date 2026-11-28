export const locales = ["es", "pt"] as const;
export type Locale = (typeof locales)[number];
/** O TORQ AI atende o Paraguai: sem escolha salva, o site abre em espanhol. */
export const defaultLocale: Locale = "es";
export const LOCALE_COOKIE = "torq_locale";

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (locales as readonly string[]).includes(value);
}

/**
 * Idioma quando a pessoa ainda não escolheu (sem cookie): sempre espanhol, mesmo com o navegador em português.
 * A escolha PT/ES no menu fica salva no cookie e passa a valer em todas as telas.
 */
export function localeFromAcceptLanguage(_header: string | null): Locale {
  return defaultLocale;
}
