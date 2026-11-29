import { NextResponse, type NextRequest } from "next/server";
import { createClient, getProfile, getUser } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { getDictionary } from "@/lib/i18n/server";
import { isUuid } from "@/lib/validations/common";
import { orderPdfStrings } from "@/lib/pdf/strings";
import { renderOrder, type OrderPdfData } from "@/lib/pdf/report-document";
import { getMyWorkshop, numTag, shopDate, shopMoney, usageUnit, workshopTz, type ShopVehicle } from "@/lib/workshop";
import { logEvent } from "@/lib/log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });

/** PDF da ordem de serviço (somente membros da oficina, via RLS). */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!isSupabaseConfigured) return fail("not_configured", 503);
  const user = await getUser();
  if (!user) return fail("unauthorized", 401);
  const account = await getProfile();
  if (account?.suspended) return fail("account_suspended", 403);
  const { id } = await params;
  if (!isUuid(id)) return fail("not_found", 404);

  const mine = await getMyWorkshop();
  const ws = mine?.workshop;
  if (!ws) return fail("not_found", 404);
  const supabase = await createClient();
  const { data: order } = await supabase
    .from("service_orders")
    .select("*, clients(name, phone, email, document), shop_vehicles(*), service_order_items(*)")
    .eq("id", id)
    .eq("workshop_id", ws.id)
    .maybeSingle();
  if (!order) return fail("not_found", 404);

  const { t, locale } = await getDictionary();
  // Orçamento (?tipo=orcamento): mesmo documento, com título de orçamento e sem as assinaturas de entrega
  const quote = req.nextUrl.searchParams.get("tipo") === "orcamento";
  // Logo da oficina (migração 19; sem a tabela, o PDF sai sem logo)
  const { data: logoRow } = await supabase.from("workshop_logos").select("data").eq("workshop_id", ws.id).maybeSingle();
  const logo = (logoRow as { data?: string } | null)?.data ?? null;
  // Quem abriu a OS (B13)
  const { data: team } = await supabase.rpc("workshop_team");
  const opener = ((team ?? []) as { user_id: string; full_name: string | null; email: string }[]).find((m) => m.user_id === order.created_by);
  const w = t.app.workshop;
  const tz = workshopTz(ws.country);
  const money = (n: number) => shopMoney(n, ws.currency, locale);
  const nf = (n: number) => Number(n).toLocaleString(numTag(locale), { maximumFractionDigits: 2 });
  const c = order.clients as { name: string; phone: string | null; email: string | null; document: string | null };
  const v = order.shop_vehicles as ShopVehicle;
  type Item = { kind: "labor" | "part"; description: string; quantity: number; unit_price: number; created_at: string };
  const items = ((order.service_order_items ?? []) as Item[]).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const sum = (k: Item["kind"]) => items.filter((i) => i.kind === k).reduce((s, i) => s + Number(i.quantity) * Number(i.unit_price), 0);
  const fuel = v.fuel && v.fuel in t.app.garage.fuels ? t.app.garage.fuels[v.fuel as keyof typeof t.app.garage.fuels] : null;
  const km = order.mileage ?? v.mileage;

  const data: OrderPdfData = {
    lang: locale,
    heavy: account?.segment === "heavy",
    number: String(order.number).padStart(5, "0"),
    quote,
    logo: logo && /^data:image\/(png|jpeg);base64,/.test(logo) ? logo : null,
    issued: new Intl.DateTimeFormat(numTag(locale), { dateStyle: "long", timeStyle: "short", timeZone: tz }).format(new Date()),
    workshop: { name: ws.name, lines: [ws.legal_id, ws.phone, ws.email, [ws.address, ws.city].filter(Boolean).join(" · ")].filter(Boolean) as string[] },
    client: { name: c.name, lines: [c.document, c.phone, c.email].filter(Boolean) as string[] },
    vehicle: {
      title: `${v.make} ${v.model}${v.year ? ` ${v.year}` : ""}`,
      lines: [v.plate, v.vin && `VIN ${v.vin}`, [v.engine, fuel].filter(Boolean).join(" · "), km != null ? `${nf(km)} ${usageUnit(v.category)}` : null].filter(Boolean) as string[],
    },
    status: w.orders.status[order.status],
    opened: shopDate(order.opened_at, locale, tz),
    closed: order.closed_at ? shopDate(order.closed_at, locale, tz) : null,
    openedBy: opener ? opener.full_name || opener.email : null,
    complaint: order.complaint,
    diagnosis: order.diagnosis,
    notes: order.notes,
    items: items.map((i) => ({
      description: i.description,
      kind: w.orders.kinds[i.kind],
      quantity: nf(i.quantity),
      unitPrice: money(Number(i.unit_price)),
      subtotal: money(Number(i.quantity) * Number(i.unit_price)),
    })),
    labor: money(sum("labor")),
    parts: money(sum("part")),
    total: money(Number(order.total)),
  };

  let pdf: Buffer;
  try {
    pdf = await renderOrder(orderPdfStrings[locale], data);
  } catch (err) {
    await logEvent("error", "order_pdf", err instanceof Error ? err.message : String(err), { order: id });
    return fail("render_failed", 500);
  }
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="OS-${data.number}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
