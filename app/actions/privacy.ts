"use server";

import { redirect } from "next/navigation";
import { createClient, requireUser } from "@/lib/supabase/server";
import { removeAttachments } from "@/lib/media/server";
import { logEvent } from "@/lib/log";

export interface DeleteState {
  error?: "confirm" | "files" | "admin" | "generic";
}

/**
 * Exclui a conta do próprio usuário: primeiro os arquivos do Storage (fotos e gravações),
 * depois a conta e todos os dados ligados a ela (veículos, conversas, oficina, assinaturas).
 */
export async function deleteMyAccount(_: DeleteState, fd: FormData): Promise<DeleteState> {
  const user = await requireUser("/conta");
  const word = String(fd.get("expected") ?? "");
  if (!word || String(fd.get("confirm") ?? "").trim().toUpperCase() !== word.toUpperCase()) return { error: "confirm" };
  const supabase = await createClient();

  // Remove todos os arquivos (inclusive os já vencidos que a limpeza diária ainda não apagou)
  for (let i = 0; i < 50; i++) {
    const { data } = await supabase.from("attachments").select("id, storage_path, uploaded").eq("user_id", user.id).limit(200);
    if (!data?.length) break;
    const before = data.length;
    await removeAttachments(supabase, data);
    const { count: left } = await supabase.from("attachments").select("id", { count: "exact", head: true }).eq("user_id", user.id);
    if ((left ?? 0) >= before) break; // nada saiu: não insistir
  }
  const { count } = await supabase.from("attachments").select("id", { count: "exact", head: true }).eq("user_id", user.id);
  if ((count ?? 0) > 0) return { error: "files" };

  const { error } = await supabase.rpc("delete_my_account", { p_confirm: "DELETE" });
  if (error) {
    if (error.message.includes("admin_account")) return { error: "admin" };
    await logEvent("error", "delete_account", error.message);
    return { error: "generic" };
  }
  await logEvent("info", "delete_account", "conta excluída pelo usuário");
  await supabase.auth.signOut();
  redirect("/?conta=excluida");
}
