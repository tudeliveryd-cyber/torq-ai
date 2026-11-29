"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient, requireUser } from "@/lib/supabase/server";
import { vehicleSchema, type VehicleField } from "@/lib/validations/vehicle";
import { isUuid } from "@/lib/validations/common";

export interface VehicleState {
  fieldErrors?: Partial<Record<VehicleField, true>>;
  error?: "generic" | "limit" | "notFound" | "heavy";
  limit?: number;
}

function parse(formData: FormData) {
  return vehicleSchema.safeParse({
    category: formData.get("category") ?? "car",
    make: formData.get("make") ?? "",
    model: formData.get("model") ?? "",
    year: formData.get("year") ?? "",
    engine: formData.get("engine") ?? "",
    fuel: formData.get("fuel") ?? "",
    mileage: formData.get("mileage") ?? "",
    plate: formData.get("plate") ?? "",
  });
}

function fieldErrors(issues: { path: PropertyKey[] }[]) {
  const out: Partial<Record<VehicleField, true>> = {};
  for (const i of issues) out[i.path[0] as VehicleField] = true;
  return out;
}

export async function createVehicle(_: VehicleState, formData: FormData): Promise<VehicleState> {
  await requireUser("/garagem/novo");
  const parsed = parse(formData);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error.issues) };

  const supabase = await createClient();
  const { data, error } = await supabase.from("vehicles").insert(parsed.data).select("id").single();
  if (error) {
    if (error.message?.includes("vehicle_limit")) return { error: "limit", limit: Number(error.hint) || undefined };
    if (/heavy_plan_required|specialty_plan_required/.test(error.message ?? "")) return { error: "heavy" };
    return { error: "generic" };
  }
  revalidatePath("/garagem");
  revalidatePath("/painel");

  // Veículo identificado numa conversa: vincula e volta para a conversa
  const conversationId = formData.get("conversationId");
  if (isUuid(conversationId)) {
    await supabase.from("conversations").update({ vehicle_id: data.id }).eq("id", conversationId);
    revalidatePath(`/assistente/${conversationId}`);
    redirect(`/assistente/${conversationId}`);
  }
  redirect(`/garagem/${data.id}`);
}

export async function updateVehicle(id: string, _: VehicleState, formData: FormData): Promise<VehicleState> {
  await requireUser(`/garagem/${id}/editar`);
  const parsed = parse(formData);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error.issues) };

  const supabase = await createClient();
  const { data, error } = await supabase.from("vehicles").update(parsed.data).eq("id", id).select("id");
  if (error) return { error: /heavy_plan_required|specialty_plan_required/.test(error.message ?? "") ? "heavy" : "generic" };
  if (!data?.length) return { error: "notFound" };
  revalidatePath("/garagem");
  revalidatePath(`/garagem/${id}`);
  redirect(`/garagem/${id}`);
}

export async function deleteVehicle(id: string) {
  await requireUser("/garagem");
  const supabase = await createClient();
  await supabase.from("vehicles").delete().eq("id", id);
  revalidatePath("/garagem");
  revalidatePath("/painel");
  redirect("/garagem");
}
