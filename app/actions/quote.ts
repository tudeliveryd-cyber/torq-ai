"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Resposta do cliente ao orçamento (página pública, sem login). */
export async function respondQuote(token: string, fd: FormData) {
  if (!UUID.test(token)) redirect("/");
  const decision = String(fd.get("decision") ?? "");
  const name = String(fd.get("name") ?? "").trim().slice(0, 80);
  if (!["approved", "rejected"].includes(decision) || name.length < 2) redirect(`/orcamento/${token}?r=invalid`);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("respond_quote", { p_token: token, p_decision: decision, p_name: name });
  redirect(`/orcamento/${token}?r=${error ? "error" : String(data ?? "error")}`);
}
