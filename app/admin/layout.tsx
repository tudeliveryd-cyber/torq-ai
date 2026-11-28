import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { requireAdmin } from "@/lib/admin";

export const metadata: Metadata = { title: { default: "Administração", template: "%s · Admin TORQ AI" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, supabase } = await requireAdmin();
  // Alertas no menu: pedidos de assinatura e cobranças aguardando confirmação, chamados abertos.
  const count = (q: PromiseLike<{ count: number | null }>) => Promise.resolve(q).then((r) => r.count ?? 0, () => 0);
  const [payments, requests, tickets] = await Promise.all([
    count(supabase.from("payments").select("id", { count: "exact", head: true }).eq("status", "pending")),
    count(supabase.from("subscriptions").select("id", { count: "exact", head: true }).eq("status", "pending")),
    count(supabase.from("support_tickets").select("id", { count: "exact", head: true }).eq("status", "open")),
  ]);
  return (
    <AdminShell email={user.email ?? ""} alerts={{ payments, requests, tickets }}>
      {children}
    </AdminShell>
  );
}
