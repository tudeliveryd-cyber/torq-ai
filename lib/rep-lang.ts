import "server-only";
import { cookies } from "next/headers";

/* Idioma do link do vendedor/dono (/v): espanhol por padrão; o vendedor troca no topo (PT/ES) e fica lembrado no celular. */
export type RepLang = "es" | "pt";
export const REP_LANG_COOKIE = "v_lang";

export async function repLang(): Promise<RepLang> {
  return (await cookies()).get(REP_LANG_COOKIE)?.value === "pt" ? "pt" : "es";
}
/** t("texto em espanhol", "texto em português") */
export const tr = (lang: RepLang) => (es: string, pt: string) => (lang === "pt" ? pt : es);
