import { NextResponse, type NextRequest } from "next/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { supabaseUrl } from "@/lib/env";
import { pagoparKeys, validNotifyToken } from "@/lib/pagopar";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * "URL de respuesta" do Pagopar: avisa quando um link de pagamento do Painel é pago (ou estornado).
 * Confere o token (sha1(chave privada + hash_pedido)) antes de marcar qualquer coisa e devolve
 * o próprio resultado, como o Pagopar pede (senão ele repete o aviso a cada 10 minutos).
 */
export async function POST(request: NextRequest) {
  const k = pagoparKeys();
  const serviceKey = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!k || !serviceKey || !supabaseUrl) return NextResponse.json({ error: "not_configured" }, { status: 503 });
  const body = (await request.json().catch(() => null)) as { resultado?: Record<string, unknown>[] } | null;
  const r = Array.isArray(body?.resultado) ? body!.resultado[0] : null;
  const hash = typeof r?.hash_pedido === "string" ? r.hash_pedido : "";
  if (!r || !hash || !validNotifyToken(k.priv, hash, String(r.token ?? ""))) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const db = createAdminClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: ch } = await db.from("sales_charges").select("*").eq("provider", "pagopar").eq("provider_ref", hash).maybeSingle();
  if (ch) {
    const { chargePaid, chargeReversed } = await import("@/lib/sales-pay");
    if (r.pagado === true) await chargePaid(db, ch);
    else await chargeReversed(db, ch);
  }
  return NextResponse.json(body!.resultado);
}
