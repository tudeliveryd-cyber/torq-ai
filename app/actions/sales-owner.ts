"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSales } from "@/lib/sales-auth";
import { asuncionInstant } from "@/lib/sales";
import type { AdminState } from "@/app/actions/admin";

/* Minha agenda (migração 34): compromissos pessoais de quem entra no Painel. O RLS deixa cada um ver só os seus. */

const uuid = z.string().uuid();
const KINDS = ["meeting", "call", "visit", "task", "reminder"];
const opt = (fd: FormData, k: string, max: number) => {
  const v = String(fd.get(k) ?? "").trim().slice(0, max);
  return v || null;
};
const missing = (code?: string) => code === "42P01" || code === "PGRST205";
const refresh = () => {
  revalidatePath("/comercial", "layout");
  revalidatePath("/minha-agenda");
};

export async function saveOwnerTask(_: AdminState, fd: FormData): Promise<AdminState> {
  const { supabase, user } = await requireSales("/comercial/minha");
  const id = String(fd.get("id") ?? "");
  const title = String(fd.get("title") ?? "").trim();
  if (title.length < 2) return { error: "Escreva o que é o compromisso." };
  const date = String(fd.get("date") ?? "");
  const time = String(fd.get("time") ?? "").trim();
  const allDay = !time;
  const starts = asuncionInstant(date, allDay ? "08:00" : time);
  if (!starts) return { error: "Informe a data (e a hora, se tiver)." };
  const kind = KINDS.includes(String(fd.get("kind"))) ? String(fd.get("kind")) : "meeting";
  const row = {
    kind, title: title.slice(0, 160), starts_at: starts, all_day: allDay,
    contact_name: opt(fd, "contact_name", 120), contact_phone: opt(fd, "contact_phone", 30),
    address: opt(fd, "address", 300), notes: opt(fd, "notes", 1000), updated_at: new Date().toISOString(),
  };
  const { error } = uuid.safeParse(id).success
    ? await supabase.from("sales_owner_tasks").update(row).eq("id", id)
    : await supabase.from("sales_owner_tasks").insert({ ...row, user_id: user.id });
  if (error) return { error: missing(error.code) ? "Falta rodar a migração 34 no Supabase." : "Não foi possível salvar o compromisso." };
  refresh();
  return { ok: true, message: "Compromisso salvo." };
}

async function patch(fd: FormData, values: Record<string, unknown>) {
  const { supabase } = await requireSales("/comercial/minha");
  const id = String(fd.get("id") ?? "");
  if (!uuid.safeParse(id).success) return;
  await supabase.from("sales_owner_tasks").update({ ...values, updated_at: new Date().toISOString() }).eq("id", id);
  refresh();
}

/** Marca como feito ou volta para pendente. */
export async function toggleOwnerTask(fd: FormData) {
  await patch(fd, { done_at: fd.get("done") === "1" ? new Date().toISOString() : null });
}
/** Excluir sem perder: some da agenda, mas dá para desfazer. */
export async function deleteOwnerTask(fd: FormData) {
  await patch(fd, { deleted_at: new Date().toISOString() });
}
export async function restoreOwnerTask(fd: FormData) {
  await patch(fd, { deleted_at: null });
}
