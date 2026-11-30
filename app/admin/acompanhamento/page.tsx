import clsx from "clsx";
import { displayLogin } from "@/lib/login-id";
import { Search, UserCheck } from "lucide-react";
import Link from "@/components/app/app-link";
import { AdminPage, Badge } from "@/components/admin/ui";
import { ProgressBar, StepDots } from "@/components/admin/progress";
import { requireAdmin } from "@/lib/admin";
import { needsHelp, progressScore, progressSteps, type ProgressRow, type TrialRow } from "@/lib/customer-progress";

export const metadata = { title: "Acompanhamento" };
export const dynamic = "force-dynamic";

interface UserRow { id: string; email: string; full_name: string | null; account_type: string; plan_id: string; created_at: string; last_sign_in_at: string | null }

const FILTERS = [
  ["ajuda", "Precisa de ajuda"],
  ["teste", "Em teste"],
  ["completos", "Completos"],
  ["todos", "Todos"],
] as const;

export default async function FollowUpPage({ searchParams }: { searchParams: Promise<{ f?: string; q?: string }> }) {
  const { supabase, user: me } = await requireAdmin();
  const sp = await searchParams;
  const f = (FILTERS.find(([k]) => k === sp.f)?.[0] ?? "ajuda") as (typeof FILTERS)[number][0];
  const q = (sp.q ?? "").trim().slice(0, 80);
  const [{ data: users }, { data: trials }] = await Promise.all([
    supabase.rpc("admin_list_users", { p_search: q || null, p_limit: 100, p_offset: 0 }),
    supabase.rpc("admin_trials"),
  ]);
  const list = ((users ?? []) as UserRow[]).filter((u) => u.id !== me.id);
  const { data: prog, error } = list.length ? await supabase.rpc("admin_customer_progress", { p_users: list.map((u) => u.id) }) : { data: [], error: null };
  const byUser = new Map(((prog ?? []) as ProgressRow[]).map((p) => [p.user_id, p]));
  const inTrial = new Map(((trials ?? []) as TrialRow[]).map((t) => [t.user_id, t]));
  const rows = list
    .map((u) => ({ u, steps: byUser.get(u.id) ? progressSteps(byUser.get(u.id)!) : null }))
    .filter((r) => r.steps);
  const count = {
    ajuda: rows.filter((r) => needsHelp(r.steps!)).length,
    teste: rows.filter((r) => inTrial.has(r.u.id)).length,
    completos: rows.filter((r) => progressScore(r.steps!) === 8).length,
    todos: rows.length,
  };
  const shown = rows
    .filter((r) => (f === "ajuda" ? needsHelp(r.steps!) : f === "teste" ? inTrial.has(r.u.id) : f === "completos" ? progressScore(r.steps!) === 8 : true))
    .sort((a, b) => progressScore(a.steps!) - progressScore(b.steps!));
  const date = (d: string | null) => (d ? new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Asuncion", day: "2-digit", month: "2-digit" }).format(new Date(d)) : "Nunca");
  return (
    <AdminPage title="Acompanhamento" subtitle="O que cada cliente já fez no sistema. Quem está com menos passos aparece primeiro, para você ajudar.">
      {error && <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Esta lista precisa da migração 23 no Supabase.</p>}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-mist-200/70 p-1 sm:grid-cols-4 lg:inline-grid" data-testid="follow-tabs">
          {FILTERS.map(([k, label]) => (
            <Link
              key={k}
              href={`/admin/acompanhamento?f=${k}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
              className={clsx("flex min-h-[40px] items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold", f === k ? "bg-white text-graphite shadow-[0_1px_2px_rgba(16,24,40,.08)]" : "text-graphite-600")}
            >
              {label}
              <span className="tabular-nums text-graphite-500">{count[k]}</span>
            </Link>
          ))}
        </div>
        <form className="relative w-full lg:max-w-xs" role="search">
          <input type="hidden" name="f" value={f} />
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-graphite-500" strokeWidth={1.75} aria-hidden="true" />
          <input name="q" defaultValue={q} placeholder="Nome ou e-mail" className="h-11 w-full rounded-lg border border-mist-200 bg-white pl-9 pr-3 text-[15px]" />
        </form>
      </div>
      {shown.length === 0 ? (
        <div className="rounded-xl border border-dashed border-mist-200 bg-white px-6 py-12 text-center">
          <UserCheck className="mx-auto h-6 w-6 text-graphite-500" strokeWidth={1.75} aria-hidden="true" />
          <p className="mt-3 font-medium">{f === "ajuda" ? "Ninguém precisando de ajuda agora." : "Nenhum cliente com esse filtro."}</p>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2" data-testid="follow-list">
          {shown.map(({ u, steps }) => {
            const t = inTrial.get(u.id);
            const pending = steps!.filter((s) => !s.done).slice(0, 3).map((s) => s.label);
            return (
              <li key={u.id} className="min-w-0 rounded-xl border border-mist-200 bg-white p-5" data-testid="follow-item">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{byUser.get(u.id)?.workshop_name || u.full_name || displayLogin(u.email)}</p>
                    <p className="truncate text-sm text-graphite-600">{displayLogin(u.email)}</p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    {needsHelp(steps!) && <Badge tone="warn">Precisa de ajuda</Badge>}
                    {t && <Badge tone="brand">Teste · {t.days_left} d</Badge>}
                  </div>
                </div>
                <div className="mt-3"><ProgressBar steps={steps!} /></div>
                <div className="mt-3 flex items-center justify-between gap-3 text-xs text-graphite-500">
                  <StepDots steps={steps!} />
                  <span>Último acesso: {date(u.last_sign_in_at)}</span>
                </div>
                {pending.length > 0 && <p className="mt-2 text-sm text-graphite-600">Próximo: {pending.join(" · ")}</p>}
                <div className="mt-4">
                  <Link href={`/admin/usuarios/${u.id}`} className="inline-flex h-10 items-center rounded-lg border border-mist-200 px-3.5 text-sm font-medium hover:border-graphite-500">Abrir cliente</Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </AdminPage>
  );
}
