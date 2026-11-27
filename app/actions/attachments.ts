"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient, requireUser } from "@/lib/supabase/server";
import { getPlanFeatures } from "@/lib/usage";
import { IMAGE_MAX_DIMENSION, IMAGE_UPLOAD_MAX_BYTES } from "@/lib/media/config";
import { downloadBytes, removeAttachments, signedUrls, sniffImage } from "@/lib/media/server";
import { isUuid } from "@/lib/validations/common";

export type AttachmentError = "plan_required" | "invalid" | "too_large" | "too_many_pending" | "upload_failed" | "generic";

const MAX_PENDING = 12;

const prepareSchema = z.object({
  size: z.number().int().positive().max(IMAGE_UPLOAD_MAX_BYTES),
  width: z.number().int().positive().max(IMAGE_MAX_DIMENSION),
  height: z.number().int().positive().max(IMAGE_MAX_DIMENSION),
});

/**
 * Registra uma foto antes do envio. O navegador só consegue enviar o arquivo
 * para o caminho registrado aqui (regra do Storage).
 */
export async function prepareImageUpload(input: { size: number; width: number; height: number }) {
  const user = await requireUser("/assistente");
  const parsed = prepareSchema.safeParse(input);
  if (!parsed.success) {
    return { error: (input.size > IMAGE_UPLOAD_MAX_BYTES ? "too_large" : "invalid") as AttachmentError };
  }
  const supabase = await createClient();
  const { allowMedia } = await getPlanFeatures(supabase, user.id);
  if (!allowMedia) return { error: "plan_required" as AttachmentError };

  const { count } = await supabase
    .from("attachments")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .is("message_id", null);
  if ((count ?? 0) >= MAX_PENDING) return { error: "too_many_pending" as AttachmentError };

  const id = randomUUID();
  const path = `${user.id}/${id}.jpg`;
  const { error } = await supabase.from("attachments").insert({
    id,
    kind: "image",
    storage_path: path,
    mime_type: "image/jpeg",
    size_bytes: parsed.data.size,
    width: parsed.data.width,
    height: parsed.data.height,
  });
  if (error) return { error: "generic" as AttachmentError };
  return { id, path };
}

/** Confirma o envio: confere que o arquivo existe e é realmente uma imagem. */
export async function confirmImageUpload(id: string) {
  await requireUser("/assistente");
  if (!isUuid(id)) return { error: "invalid" as AttachmentError };
  const supabase = await createClient();
  const { data: row } = await supabase.from("attachments").select("id, storage_path, uploaded").eq("id", id).maybeSingle();
  if (!row) return { error: "invalid" as AttachmentError };

  const bytes = await downloadBytes(supabase, row.storage_path);
  if (!bytes || !sniffImage(bytes)) {
    await removeAttachments(supabase, [{ ...row, uploaded: !!bytes }]);
    return { error: (bytes ? "invalid" : "upload_failed") as AttachmentError };
  }
  await supabase.from("attachments").update({ uploaded: true, size_bytes: bytes.length }).eq("id", id);
  const urls = await signedUrls(supabase, [row.storage_path]);
  return { id, url: urls.get(row.storage_path) ?? null };
}

/** Exclui um anexo (arquivo e registro). */
export async function deleteAttachment(id: string) {
  await requireUser("/conta/arquivos");
  if (!isUuid(id)) return { ok: false };
  const supabase = await createClient();
  const { data: row } = await supabase.from("attachments").select("id, storage_path, uploaded").eq("id", id).maybeSingle();
  if (!row) return { ok: false };
  const { removed } = await removeAttachments(supabase, [row]);
  revalidatePath("/conta/arquivos");
  revalidatePath("/assistente", "layout");
  return { ok: removed === 1 };
}

/** Exclui todas as fotos e gravações do usuário. */
export async function deleteAllAttachments() {
  const user = await requireUser("/conta/arquivos");
  const supabase = await createClient();
  let total = 0;
  for (;;) {
    const { data } = await supabase
      .from("attachments")
      .select("id, storage_path, uploaded")
      .eq("user_id", user.id)
      .gt("expires_at", new Date().toISOString())
      .limit(200);
    if (!data?.length) break;
    const { removed } = await removeAttachments(supabase, data);
    total += removed;
    if (removed < data.length) break;
  }
  revalidatePath("/conta/arquivos");
  revalidatePath("/assistente", "layout");
  return { removed: total };
}
