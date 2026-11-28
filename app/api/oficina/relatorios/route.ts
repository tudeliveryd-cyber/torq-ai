import { NextResponse, type NextRequest } from "next/server";
import { createClient, getProfile, getUser } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { getDictionary } from "@/lib/i18n/server";
import { getMyWorkshop, localDay, workshopTz } from "@/lib/workshop";
import { monthReport, validMonth } from "@/lib/workshop-report";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
/** Célula CSV segura (aspas e proteção contra fórmulas no Excel). */
const cell = (v: string | number | null) => {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};

export async function GET(req: NextRequest) {
  if (!isSupabaseConfigured) return fail("not_configured", 503);
  if (!(await getUser())) return fail("unauthorized", 401);
  if ((await getProfile())?.suspended) return fail("account_suspended", 403);
  const mine = await getMyWorkshop();
  const ws = mine?.workshop;
  if (!ws) return fail("not_found", 404);
  // Dados financeiros: somente o responsável pela oficina
  if (mine?.role !== "owner") return fail("owner_only", 403);
  const tz = workshopTz(ws.country);
  const month = validMonth(req.nextUrl.searchParams.get("mes")) ?? localDay(new Date(), tz).slice(0, 7);
  const { locale } = await getDictionary();
  const rep = await monthReport(await createClient(), ws.id, month, tz);
  const head = locale === "es" ? ["OS", "Fecha de cierre", "Cliente", "Vehículo", "Chapa", `Total (${ws.currency})`] : ["OS", "Data de fechamento", "Cliente", "Veículo", "Placa", `Total (${ws.currency})`];
  const rows = rep.deliveredOrders.map((o) => [o.number, localDay(o.closed_at, tz), o.client, o.vehicle, o.plate, o.total.toFixed(2)]);
  const csv = "﻿" + [head, ...rows].map((r) => r.map(cell).join(";")).join("\r\n") + "\r\n";
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="torq-oficina-${month}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
