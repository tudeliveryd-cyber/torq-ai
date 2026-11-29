/** Link curto e com o nome da oficina para o orçamento: /p/<oficina>/<código>. O código é o token (uuid) em base 62. */
const ALPHA = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function uuidToCode(uuid: string): string {
  let n = BigInt("0x" + uuid.replace(/-/g, ""));
  let s = "";
  while (n > 0n) {
    s = ALPHA[Number(n % 62n)] + s;
    n /= 62n;
  }
  return s.padStart(22, "0");
}

export function codeToUuid(code: string): string | null {
  if (!/^[0-9A-Za-z]{22}$/.test(code)) return null;
  let n = 0n;
  for (const ch of code) n = n * 62n + BigInt(ALPHA.indexOf(ch));
  const hex = n.toString(16).padStart(32, "0");
  if (hex.length !== 32) return null;
  const u = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  return UUID.test(u) ? u : null;
}

export function shopSlug(name: string): string {
  const s = name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");
  return s || "taller";
}

export function quotePath(workshopName: string, token: string) {
  return `/p/${shopSlug(workshopName)}/${uuidToCode(token)}`;
}
