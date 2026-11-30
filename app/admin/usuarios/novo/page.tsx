import { Clock3 } from "lucide-react";
import Link from "@/components/app/app-link";
import { AdminPage } from "@/components/admin/ui";
import { BackLink } from "@/components/app/back-link";
import { CreateCustomerForm } from "@/components/admin/customer";
import { requireAdmin } from "@/lib/admin";
import { planLabel } from "@/lib/plan-label";

export const metadata = { title: "Novo cliente" };

export default async function NewCustomerPage({ searchParams }: { searchParams: Promise<{ pendente?: string }> }) {
  const { supabase } = await requireAdmin();
  const { pendente } = await searchParams;
  let pending: { id: string; data: Record<string, unknown> } | null = null;
  if (pendente && /^[0-9a-f-]{36}$/i.test(pendente)) {
    const { data: d } = await supabase.from("admin_customer_drafts").select("id, data").eq("id", pendente).maybeSingle();
    if (d) pending = d as { id: string; data: Record<string, unknown> };
  }
  const { data } = await supabase.from("plans").select("id, name, public_listed, specialties").neq("id", "free").eq("active", true).order("sort_order");
  const plans = ((data ?? []) as { id: string; name: string; public_listed?: boolean; specialties?: string[] | null }[])
    .filter((p) => p.public_listed !== false)
    .map((p) => ({ id: p.id, label: planLabel(p.name, p.specialties), specialties: p.specialties ?? [] }));
  return (
    <AdminPage title="Novo cliente" subtitle="Crie a conta sem o cliente precisar se cadastrar. Ele recebe um link para criar a própria senha.">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BackLink href="/admin/usuarios" label="Usuários" />
        <Link href="/admin/usuarios/pendentes" className="inline-flex h-10 items-center gap-2 rounded-lg border border-mist-200 bg-white px-3.5 text-sm font-medium hover:border-graphite-500" data-testid="go-pending">
          <Clock3 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          Pendentes
        </Link>
      </div>
      <section className="rounded-xl border border-mist-200 bg-white p-6">
        <CreateCustomerForm plans={plans} pending={pending} key={pending?.id ?? "novo"} />
      </section>
    </AdminPage>
  );
}
