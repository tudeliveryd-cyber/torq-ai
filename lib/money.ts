/** Converte valor digitado em número. Aceita "150.000", "150000", "1.234,50", "1234.50", "89,9". */
export function parseMoney(raw: string): number {
  let s = raw.replace(/[^\d.,-]/g, "");
  if (!s) return NaN;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if ((s.match(/\./g) ?? []).length > 1 || /\.\d{3}$/.test(s)) s = s.replace(/\./g, "");
  return Number(s);
}
