/** Substitui {chaves} no texto: fmt("Olá, {name}", { name: "Ana" }). */
export function fmt(text: string, vars: Record<string, string | number>) {
  return text.replace(/\{(\w+)\}/g, (_, k: string) => (k in vars ? String(vars[k]) : `{${k}}`));
}
