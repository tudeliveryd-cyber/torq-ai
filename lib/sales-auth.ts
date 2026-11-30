import "server-only";
import { notFound } from "next/navigation";
import { createClient, requireUser } from "@/lib/supabase/server";

/** Acesso ao Comercial: administradores ou equipe comercial (ex.: o sócio). */
export async function requireSales(next = "/comercial") {
  const user = await requireUser(next);
  const supabase = await createClient();
  const [{ data: admin }, { data: staff }] = await Promise.all([supabase.rpc("is_admin"), supabase.rpc("is_sales_staff")]);
  const isAdmin = admin === true;
  if (!isAdmin && staff !== true) notFound();
  const meta = (user.user_metadata ?? {}) as { full_name?: string; name?: string };
  const name = (meta.full_name || meta.name || user.email?.split("@")[0] || "Equipe").slice(0, 120);
  return { user, supabase, isAdmin, name };
}
