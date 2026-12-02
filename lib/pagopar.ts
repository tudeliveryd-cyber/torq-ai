import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

/*
 * Pagopar (Paraguai): link de pagamento das mensalidades do Painel Araújo Tech.
 * Chaves da conta Pagopar (Integrar con mi sitio web) na Vercel: PAGOPAR_PUBLIC_KEY e PAGOPAR_PRIVATE_KEY.
 * - iniciar-transaccion: cria o pedido e devolve o hash → link https://www.pagopar.com/pagos/{hash}
 * - URL de resposta (webhook): /api/pagopar, avisa quando pagam (token = sha1(privada + hash_pedido))
 * - traer: consulta o pedido (token = sha1(privada + "CONSULTA"))
 */

const API = process.env.PAGOPAR_API_URL || "https://api.pagopar.com/api"; // trocável só para testes
const sha1 = (s: string) => createHash("sha1").update(s).digest("hex");

export function pagoparKeys(): { pub: string; priv: string } | null {
  const pub = (process.env.PAGOPAR_PUBLIC_KEY ?? "").trim();
  const priv = (process.env.PAGOPAR_PRIVATE_KEY ?? "").trim();
  return pub && priv ? { pub, priv } : null;
}

/** Token do iniciar-transaccion: sha1(privada + id do pedido + monto como no PHP strval(floatval())). */
export function startToken(priv: string, orderId: string, amount: number) {
  return sha1(`${priv}${orderId}${String(Number(amount))}`);
}
export const paymentUrl = (hash: string) => `https://www.pagopar.com/pagos/${encodeURIComponent(hash)}`;

/** Confere o token do aviso de pagamento (sha1(privada + hash_pedido)), em tempo constante. */
export function validNotifyToken(priv: string, hash: string, token: string) {
  const want = Buffer.from(sha1(`${priv}${hash}`));
  const got = Buffer.from(String(token ?? ""));
  return want.length === got.length && timingSafeEqual(want, got);
}

/** Data no formato do Pagopar (AAAA-MM-DD HH:MM:SS), em Assunção (UTC-3). */
export function pagoparDate(ms: number) {
  return new Date(ms - 3 * 3600e3).toISOString().replace("T", " ").slice(0, 19);
}

export interface ChargeInput {
  orderId: string; amount: number; description: string; days: number;
  buyer: { name: string; email: string; phone: string; doc: string; ruc?: string };
}

/** Cria o pedido no Pagopar e devolve o hash e o link de pagamento. */
export async function createPagoparOrder(c: ChargeInput): Promise<{ hash: string; url: string }> {
  const k = pagoparKeys();
  if (!k) throw new Error("Faltam as chaves do Pagopar na Vercel (PAGOPAR_PUBLIC_KEY e PAGOPAR_PRIVATE_KEY)");
  const amount = Math.round(c.amount);
  const body = {
    token: startToken(k.priv, c.orderId, amount),
    public_key: k.pub,
    monto_total: amount,
    tipo_pedido: "VENTA-COMERCIO",
    fecha_maxima_pago: pagoparDate(Date.now() + Math.max(1, c.days) * 864e5),
    id_pedido_comercio: c.orderId,
    descripcion_resumen: c.description.slice(0, 200),
    comprador: {
      ruc: c.buyer.ruc ?? "", email: c.buyer.email, ciudad: "1", nombre: c.buyer.name.slice(0, 100), telefono: c.buyer.phone,
      direccion: "", documento: c.buyer.doc, coordenadas: "", razon_social: "", tipo_documento: "CI", direccion_referencia: "",
    },
    compras_items: [{
      ciudad: "1", nombre: c.description.slice(0, 200), cantidad: 1, categoria: "909", public_key: k.pub, url_imagen: "",
      descripcion: c.description.slice(0, 200), id_producto: c.orderId, precio_total: amount,
      vendedor_telefono: "", vendedor_direccion: "", vendedor_direccion_referencia: "", vendedor_direccion_coordenadas: "",
    }],
  };
  const res = await fetch(`${API}/comercios/2.0/iniciar-transaccion`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });
  const j = (await res.json().catch(() => null)) as { respuesta?: boolean; resultado?: { data?: string }[] | string } | null;
  if (!res.ok || !j?.respuesta || !Array.isArray(j.resultado) || !j.resultado[0]?.data) {
    const why = j && typeof j.resultado === "string" ? j.resultado : `status ${res.status}`;
    throw new Error(`O Pagopar recusou o pedido (${why})`);
  }
  const hash = j.resultado[0].data!;
  return { hash, url: paymentUrl(hash) };
}

export interface PagoparOrder { pagado: boolean; cancelado: boolean; hash_pedido: string; numero_pedido?: string; monto?: string; fecha_pago?: string | null; forma_pago?: string }

/** Consulta um pedido pelo hash. */
export async function getPagoparOrder(hash: string): Promise<PagoparOrder | null> {
  const k = pagoparKeys();
  if (!k) return null;
  const res = await fetch(`${API}/pedidos/1.1/traer`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ hash_pedido: hash, token: sha1(`${k.priv}CONSULTA`), token_publico: k.pub }), cache: "no-store" });
  const j = (await res.json().catch(() => null)) as { respuesta?: boolean; resultado?: PagoparOrder[] } | null;
  if (!res.ok || !j?.respuesta || !Array.isArray(j.resultado) || !j.resultado[0]) return null;
  return j.resultado[0];
}
