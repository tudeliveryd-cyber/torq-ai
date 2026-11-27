import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ATTACHMENTS_BUCKET } from "./config";

export interface AttachmentRow {
  id: string;
  user_id: string;
  conversation_id: string | null;
  message_id: string | null;
  kind: "image" | "audio";
  storage_path: string;
  mime_type: string;
  size_bytes: number;
  width: number | null;
  height: number | null;
  duration_ms: number | null;
  transcript: string | null;
  uploaded: boolean;
  created_at: string;
  expires_at: string;
}

/** Confere o tipo real do arquivo pelos primeiros bytes (não confia na extensão). */
export function sniffImage(bytes: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (
    bytes.length > 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  )
    return "image/webp";
  return null;
}

export function sniffAudio(bytes: Uint8Array): boolean {
  const head = String.fromCharCode(...bytes.slice(0, 12));
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return true; // webm/mkv
  if (head.slice(4, 8) === "ftyp") return true; // mp4/m4a
  if (head.startsWith("OggS")) return true;
  if (head.startsWith("RIFF") && head.slice(8, 12) === "WAVE") return true;
  if (head.startsWith("ID3") || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)) return true; // mp3/aac
  return false;
}

/** URLs assinadas de curta duração para exibir arquivos privados. */
export async function signedUrls(supabase: SupabaseClient, paths: string[], expiresIn = 3600) {
  if (!paths.length) return new Map<string, string>();
  const { data } = await supabase.storage.from(ATTACHMENTS_BUCKET).createSignedUrls(paths, expiresIn);
  const map = new Map<string, string>();
  for (const item of data ?? []) if (item.signedUrl && item.path) map.set(item.path, item.signedUrl);
  return map;
}

/** Baixa um arquivo privado com a sessão do usuário (o RLS do Storage é aplicado). */
export async function downloadBytes(supabase: SupabaseClient, path: string) {
  const { data, error } = await supabase.storage.from(ATTACHMENTS_BUCKET).download(path);
  if (error || !data) return null;
  return new Uint8Array(await data.arrayBuffer());
}

/**
 * Apaga arquivos e registros. O registro só é apagado quando o arquivo saiu do Storage
 * (ou nunca foi enviado). Se o arquivo não puder ser removido agora, o registro é marcado
 * como vencido: some da conta na hora e a limpeza diária remove o arquivo com segurança.
 */
export async function removeAttachments(
  supabase: SupabaseClient,
  rows: Pick<AttachmentRow, "id" | "storage_path" | "uploaded">[],
) {
  if (!rows.length) return { removed: 0 };
  const { data: gone } = await supabase.storage.from(ATTACHMENTS_BUCKET).remove(rows.map((r) => r.storage_path));
  const removedPaths = new Set((gone ?? []).map((o: { name: string }) => o.name));

  const deletable = rows.filter((r) => removedPaths.has(r.storage_path) || !r.uploaded);
  const deferred = rows.filter((r) => !deletable.includes(r));
  let removed = 0;
  if (deletable.length) {
    const { data } = await supabase.from("attachments").delete().in("id", deletable.map((r) => r.id)).select("id");
    removed += data?.length ?? 0;
  }
  if (deferred.length) {
    await supabase.from("attachments").update({ expires_at: new Date().toISOString() }).in("id", deferred.map((r) => r.id));
    removed += deferred.length;
  }
  return { removed };
}
