import { NextResponse, type NextRequest } from "next/server";
import { createClient, getProfile, getUser } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { getDictionary } from "@/lib/i18n/server";
import { getPlanFeatures } from "@/lib/usage";
import { isUuid } from "@/lib/validations/common";
import { downloadBytes, sniffImage } from "@/lib/media/server";
import { pdfStrings } from "@/lib/pdf/strings";
import { renderReport, type ReportData } from "@/lib/pdf/report-document";
import { usesHours, type Conversation, type Vehicle } from "@/lib/supabase/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_PHOTOS = 6;
const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });

/**
 * Gera o relatório técnico em PDF a partir da ficha de diagnóstico salva.
 * Não chama a IA: o relatório reflete exatamente a ficha da conversa.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ conversationId: string }> }) {
  if (!isSupabaseConfigured) return fail("not_configured", 503);
  const user = await getUser();
  if (!user) return fail("unauthorized", 401);
  const account = await getProfile();
  if (account?.suspended) return fail("account_suspended", 403);
  const { conversationId } = await params;
  if (!isUuid(conversationId)) return fail("not_found", 404);

  const supabase = await createClient();
  const { allowReports } = await getPlanFeatures(supabase, user.id);
  if (!allowReports) return fail("plan_required", 403);

  const { data: conv } = await supabase.from("conversations").select("*").eq("id", conversationId).maybeSingle();
  if (!conv) return fail("not_found", 404);
  const conversation = conv as Conversation;
  if (!conversation.diagnosis) return fail("no_diagnosis", 409);

  const [{ t, locale }, vehicleRes, { data: profile }, { data: photos }] = await Promise.all([
    getDictionary(),
    conversation.vehicle_id
      ? supabase.from("vehicles").select("*").eq("id", conversation.vehicle_id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
    supabase
      .from("attachments")
      .select("storage_path, created_at")
      .eq("conversation_id", conversationId)
      .eq("kind", "image")
      .eq("uploaded", true)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: true })
      .limit(MAX_PHOTOS),
  ]);
  const vehicle = vehicleRes.data as Vehicle | null;
  const d = conversation.diagnosis;
  const nf = (n: number) => n.toLocaleString(locale === "pt" ? "pt-BR" : "es-PY");

  // Fotos (somente JPEG/PNG, que o PDF suporta; as do TORQ AI são sempre JPEG)
  const photoData: string[] = [];
  for (const p of (photos ?? []) as { storage_path: string }[]) {
    const bytes = await downloadBytes(supabase, p.storage_path);
    const mime = bytes && sniffImage(bytes);
    if (bytes && (mime === "image/jpeg" || mime === "image/png")) {
      photoData.push(`data:${mime};base64,${Buffer.from(bytes).toString("base64")}`);
    }
  }

  const now = new Date();
  const stamp = now.toISOString().slice(0, 10).replace(/-/g, "");
  const number = `TQ-${stamp}-${conversation.id.slice(0, 6).toUpperCase()}${String(now.getUTCHours()).padStart(2, "0")}${String(now.getUTCMinutes()).padStart(2, "0")}`;

  const fuelLabel = (f: string | null) => (f && f in t.app.garage.fuels ? t.app.garage.fuels[f as keyof typeof t.app.garage.fuels] : f);
  const data: ReportData = {
    lang: locale,
    heavy: account?.segment === "heavy",
    number,
    date: new Intl.DateTimeFormat(locale === "pt" ? "pt-BR" : "es-PY", { dateStyle: "long", timeStyle: "short", timeZone: "America/Asuncion" }).format(now),
    requester: (profile as { full_name?: string } | null)?.full_name ?? "",
    vehicle: vehicle
      ? {
          makeModel: `${vehicle.category && vehicle.category !== "car" ? `${t.app.garage.categories[vehicle.category]} · ` : ""}${vehicle.make} ${vehicle.model}`,
          year: String(vehicle.year),
          engine: vehicle.engine,
          fuel: fuelLabel(vehicle.fuel),
          mileage: usesHours(vehicle.category) ? `${nf(vehicle.mileage)} h` : `${nf(vehicle.mileage)} km`,
          plate: vehicle.plate,
        }
      : {
          makeModel: [d.vehicle.make, d.vehicle.model].filter(Boolean).join(" ") || null,
          year: d.vehicle.year ? String(d.vehicle.year) : null,
          engine: d.vehicle.engine,
          fuel: fuelLabel(d.vehicle.fuel),
          mileage: null,
          plate: null,
        },
    diagnosis: d,
    photos: photoData,
  };

  let pdf: Buffer;
  try {
    pdf = await renderReport(pdfStrings[locale], data);
  } catch (err) {
    console.error("[TORQ AI] Falha ao gerar o PDF:", err instanceof Error ? err.message : err);
    return fail("render_failed", 500);
  }

  await Promise.all([
    supabase.from("reports").insert({ conversation_id: conversation.id, vehicle_id: conversation.vehicle_id, number, language: locale }),
    supabase.from("usage_events").insert({ kind: "report", conversation_id: conversation.id }),
  ]);

  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${number}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
