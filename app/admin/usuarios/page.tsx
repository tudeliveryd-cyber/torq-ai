import Link from "@/components/app/app-link";
import { displayLogin } from "@/lib/login-id";
import { Clock3, UserPlus } from "lucide-react";
import { AdminPage, Badge, Table, statusTone } from "@/components/admin/ui";
import { dateTime, date, num, requireAdmin, subscriptionStatusLabel } from "@/lib/admin";
import { inputClass } from "@/components/ui/field";

export const metadata = { title: "Usuários" };

interface Row {
  id: string;
  email: string;
  full_name: string;
  account_type: "mechanic" | "workshop";
  plan_id: string;
  suspended: boolean;
  created_at: string;
  last_sign_in_at: string | null;
  subscription_status: string | null;
  period_end: string | null;
  replies_month: number;
  total_count: number;
}

const PAGE = 50;

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ q?: string; p?: string }> }) {
  const { supabase } = await requireAdmin();
  const sp = await searchParams;
  const page = Math.max(0, Number(sp.p ?? 0) || 0);
  const q = (sp.q ?? "").slice(0, 80);
  const { data, error } = await supabase.rpc("admin_list_users", { p_search: q || null, p_limit: PAGE, p_offset: page * PAGE });
  const rows = (data ?? []) as Row[];
  const total = rows[0]?.total_count ?? 0;

  return (
    <AdminPage
      title="Usuários"
      subtitle={`${num(total)} encontrado(s)`}
      actions={
        <div className="flex gap-2">
        <Link href="/admin/usuarios/pendentes" className="inline-flex h-11 items-center gap-2 self-start rounded-lg border border-mist-200 bg-white px-4 text-sm font-semibold text-graphite hover:border-graphite-500" data-testid="users-pending">
          <Clock3 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          Pendentes
        </Link>
        <Link href="/admin/usuarios/novo" className="inline-flex h-11 items-center gap-2 self-start rounded-lg bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-dark" data-testid="new-customer">
          <UserPlus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          Novo cliente
        </Link>
        </div>
      }
    >
      <form className="flex gap-2" role="search">
        <input name="q" defaultValue={q} placeholder="Buscar por nome ou e-mail" className={`${inputClass} max-w-md`} />
        <button className="h-11 rounded-lg bg-graphite px-5 text-sm font-medium text-white">Buscar</button>
      </form>
      {error && <p className="text-sm text-red-700">{error.message}</p>}
      <Table head={["Usuário", "Tipo", "Plano", "Assinatura", "Consultas no mês", "Cadastro", "Último acesso"]} empty={rows.length ? undefined : "Nenhum usuário encontrado."}>
        {rows.map((r) => (
          <tr key={r.id} className="hover:bg-mist/40">
            <td className="px-4 py-3">
              <Link href={`/admin/usuarios/${r.id}`} className="font-medium text-brand hover:text-brand-dark">{r.full_name || "—"}</Link>
              <span className="block text-xs text-graphite-500">{displayLogin(r.email)}</span>
              {r.suspended && <Badge tone="bad">Suspenso</Badge>}
            </td>
            <td className="px-4 py-3">{r.account_type === "workshop" ? "Oficina" : "Mecânico"}</td>
            <td className="px-4 py-3 font-medium uppercase">{r.plan_id}</td>
            <td className="px-4 py-3">
              {r.subscription_status ? <Badge tone={statusTone(r.subscription_status)}>{subscriptionStatusLabel[r.subscription_status]}</Badge> : "—"}
              {r.period_end && <span className="block text-xs text-graphite-500">até {date(r.period_end)}</span>}
            </td>
            <td className="px-4 py-3 tabular-nums">{num(r.replies_month)}</td>
            <td className="px-4 py-3 whitespace-nowrap">{date(r.created_at)}</td>
            <td className="px-4 py-3 whitespace-nowrap">{dateTime(r.last_sign_in_at)}</td>
          </tr>
        ))}
      </Table>
      <div className="flex justify-between text-sm">
        {page > 0 ? <Link href={`?q=${encodeURIComponent(q)}&p=${page - 1}`} className="text-brand">Anterior</Link> : <span />}
        {(page + 1) * PAGE < total && <Link href={`?q=${encodeURIComponent(q)}&p=${page + 1}`} className="text-brand">Próxima</Link>}
      </div>
    </AdminPage>
  );
}
