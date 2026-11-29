/** Links do WhatsApp (wa.me) para a oficina falar com o cliente. Nada é enviado pelo sistema: abre o WhatsApp do mecânico. */

const DIAL: Record<string, { cc: string; min: number; max: number }> = {
  PY: { cc: "595", min: 9, max: 9 },
  BR: { cc: "55", min: 10, max: 11 },
  AR: { cc: "54", min: 10, max: 11 },
  UY: { cc: "598", min: 8, max: 8 },
  BO: { cc: "591", min: 8, max: 8 },
};

/**
 * Converte o telefone cadastrado no formato internacional só com dígitos.
 * Ex.: PY "0982 086 171" → "595982086171"; BR "(45) 99999-1234" → "5545999991234".
 * Devolve null quando não dá para montar um número confiável (o WhatsApp abre para escolher o contato).
 */
export function waNumber(phone: string | null | undefined, country?: string | null): string | null {
  if (!phone) return null;
  const raw = phone.trim();
  let d = raw.replace(/\D/g, "");
  if (!d) return null;
  if (raw.startsWith("+") || d.startsWith("00")) {
    d = d.replace(/^00/, "");
    return d.length >= 8 && d.length <= 15 ? d : null;
  }
  const c = DIAL[country ?? ""];
  if (!c) return d.length >= 10 && d.length <= 15 ? d : null;
  // Já veio com o código do país (ex.: 595981…, 5545…)
  if (d.startsWith(c.cc)) {
    const rest = d.length - c.cc.length;
    if (rest >= c.min && rest <= c.max) return d;
  }
  d = d.replace(/^0+/, "");
  if (d.length < c.min || d.length > c.max) return null;
  return c.cc + d;
}

/** Link do WhatsApp com a mensagem pronta (sem número: o mecânico escolhe o contato). */
export function waLink(text: string, phone?: string | null, country?: string | null) {
  const n = waNumber(phone, country);
  return `https://wa.me/${n ?? ""}?text=${encodeURIComponent(text)}`;
}
