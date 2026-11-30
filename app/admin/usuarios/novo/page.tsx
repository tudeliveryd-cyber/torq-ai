import { AdminPage } from "@/components/admin/ui";
import { BackLink } from "@/components/app/back-link";
import { CreateCustomerForm } from "@/components/admin/customer";
import { requireAdmin } from "@/lib/admin";
import { planLabel } from "@/lib/plan-label";

export const metadata = { title: "Novo cliente" };

export default async function NewCustomerPage() {
  const { supabase } = await requireAdmin();
  const { data } = await supabase.from("plans").select("id, name, public_listed, specialties").neq("id", "free").eq("active", true).order("sort_order");
  const plans = ((data ?? []) as { id: string; name: string; public_listed?: boolean; specialties?: string[] | null }[])
    .filter((p) => p.public_listed !== false)
    .map((p) => ({ id: p.id, label: planLabel(p.name, p.specialties), specialties: p.specialties ?? [] }));
  return (
    <AdminPage title="Novo cliente" subtitle="Crie a conta sem o cliente precisar se cadastrar. Ele recebe um link para criar a própria senha.">
      <BackLink href="/admin/usuarios" label="Usuários" />
      <section className="rounded-xl border border-mist-200 bg-white p-6">
        <CreateCustomerForm plans={plans} />
      </section>
    </AdminPage>
  );
}
