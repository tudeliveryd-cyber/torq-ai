/** O que ainda falta num cadastro pendente (para a lista do Admin). */
export function draftMissing(d: Record<string, unknown>): string[] {
  const s = (k: string) => (typeof d[k] === "string" ? (d[k] as string).trim() : "");
  const miss: string[] = [];
  if (s("name").length < 2) miss.push("Nome");
  if (s("login_mode") === "username") {
    if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(s("username"))) miss.push("Usuário");
  } else if (!/^\S+@\S+\.\S+$/.test(s("email"))) miss.push("E-mail");
  if (!Array.isArray(d.specialties) || !d.specialties.length) miss.push("Especialidades");
  if (!s("plan")) miss.push("Plano");
  if (s("type") !== "mechanic") {
    if (s("shop_name").length < 2) miss.push("Nome da oficina");
    if (!s("shop_phone")) miss.push("Telefone da oficina");
    if (!s("shop_city")) miss.push("Cidade");
    if (!s("logo")) miss.push("Logo");
  }
  if (!s("phone")) miss.push("WhatsApp");
  return miss;
}
