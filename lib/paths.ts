import type { Locale } from "@/lib/i18n/config";

/**
 * Endereços públicos no idioma do visitante. Os endereços em espanhol são apelidos (rewrites no next.config)
 * das páginas originais em português, que continuam funcionando: links antigos, e-mails e favoritos não quebram.
 */
const ES = { signup: "/registro", login: "/ingresar", recover: "/recuperar-contrasena", contact: "/contacto", terms: "/terminos", privacy: "/privacidad" } as const;
const PT = { signup: "/cadastro", login: "/entrar", recover: "/recuperar-senha", contact: "/contato", terms: "/termos", privacy: "/privacidade" } as const;

export type SitePaths = { [K in keyof typeof PT]: string };
export const sitePaths = (locale: Locale): SitePaths => (locale === "es" ? ES : PT);

/** Pares [apelido em espanhol, página real] para o next.config e o middleware. */
export const ES_ALIASES: [string, string][] = (Object.keys(PT) as (keyof typeof PT)[]).map((k) => [ES[k], PT[k]]);
