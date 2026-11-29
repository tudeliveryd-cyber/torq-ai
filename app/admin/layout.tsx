import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { requireAdmin } from "@/lib/admin";

export const metadata: Metadata = { title: { default: "Administração", template: "%s · Admin TORQ AI" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, supabase } = await requireAdmin();
  // Alertas no menu: pedidos de assinatura e cobranças aguardando confirmação, chamados abertos.
  const count = (q: PromiseLike<{ count: number | null }>) => Promise.resolve(q).then((r) => r.count ?? 0, () => 0);
  // Cadastros novos (7 dias) que ainda não têm plano: aguardam o administrador liberar ou a pessoa assinar.
  const since = new Date(Date.now() - 7 * 864e5).toISOString();
  const [payments, requests, tickets, signups] = await Promise.all([
    count(supabase.from("payments").select("id", { count: "exact", head: true }).eq("status", "pending")),
    count(supabase.from("subscriptions").select("id", { count: "exact", head: true }).eq("status", "pending")),
    count(supabase.from("support_tickets").select("id", { count: "exact", head: true }).eq("status", "open")),
    count(supabase.from("profiles").select("id", { count: "exact", head: true }).eq("plan_id", "free").gte("created_at", since)),
  ]);
  return (
    <AdminShell email={user.email ?? ""} alerts={{ payments, requests, tickets, signups }}>
      {children}
    </AdminShell>
  );
}
