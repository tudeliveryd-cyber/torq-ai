"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient, requireUser } from "@/lib/supabase/server";
import { removeAttachments } from "@/lib/media/server";

const idSchema = z.string().uuid();

export async function renameConversation(id: string, title: string) {
  await requireUser("/assistente");
  const parsedId = idSchema.safeParse(id);
  const parsedTitle = z.string().trim().min(1).max(120).safeParse(title);
  if (!parsedId.success || !parsedTitle.success) return { ok: false };

  const supabase = await createClient();
  const { error } = await supabase.from("conversations").update({ title: parsedTitle.data }).eq("id", parsedId.data);
  revalidatePath("/assistente", "layout");
  return { ok: !error };
}

export async function deleteConversation(id: string) {
  await requireUser("/assistente");
  if (!idSchema.safeParse(id).success) return;
  const supabase = await createClient();
  // Fotos e gravações da conversa saem do armazenamento junto com ela
  const { data: files } = await supabase.from("attachments").select("id, storage_path, uploaded").eq("conversation_id", id);
  await removeAttachments(supabase, files ?? []);
  await supabase.from("conversations").delete().eq("id", id);
  revalidatePath("/assistente", "layout");
  revalidatePath("/painel");
  redirect("/assistente");
}
