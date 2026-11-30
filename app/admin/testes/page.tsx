import clsx from "clsx";
import { displayLogin } from "@/lib/login-id";
import { Hourglass, MessageCircle, Search } from "lucide-react";
import Link from "@/components/app/app-link";
import { AdminPage, Badge } from "@/components/admin/ui";
import { ProgressBar } from "@/components/admin/progress";
import { requireAdmin } from "@/lib/admin";
import { daysText, daysTone, progressSteps, trialOffer, type ProgressRow, type TrialRow } from "@/lib/customer-progress";
import { waLink } from "@/lib/whatsapp";

export const metadata = { title: "Testes em andamento" };
export const dynamic = "force-dynamic";

const fmt = (d: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Asuncion", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(d));

export default async function TrialsPage({ searchParams }: { searchParams: Promise<{ f?: string; q?: string }> }) {
  const { supabase } = await requireAdmin();
  const sp = await searchParams;
  const f = sp.f === "vencendo" ? "vencendo" : "todos";
  const q = (sp.q ?? "").trim().slice(0, 80);
  const { data, error } = await supabase.rpc("admin_trials");
  const all = (data ?? []) as TrialRow[];
  const { data: prog } = all.length ? await supabase.rpc("admin_customer_progress", { p_users: all.map((t) => t.user_id) }) : { data: [] };
  const byUser = new Map(((prog ?? []) as ProgressRow[]).map((p) => [p.user_id, p]));
  const norm = (x: string) => x.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const rows = all
    .filter((t) => (f === "vencendo" ? t.days_left <= 3 : true))
    .filter((t) => (q ? norm(`${t.full_name ?? ""} ${t.email} ${t.workshop_name ?? ""}`).includes(norm(q)) : true));
  const soon = all.filter((t) => t.days_left <= 3).length;
  const tab = (key: string, label: string, n: number) => (
    <Link
      href={`/admin/testes?f=${key}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
      className={clsx("flex min-h-[40px] items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold", f === key ? "bg-white text-graphite shadow-[0_1px_2px_rgba(16,24,40,.08)]" : "text-graphite-600")}
    >
      {label}
      <span className="tabular-nums text-graphite-500">{n}</span>
    </Link>
  );
  return (
    <AdminPage title="Testes em andamento" subtitle="Quem está usando um período de teste e quantos dias faltam. Nada é enviado sozinho: você decide quando chamar.">
      {error && <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Esta lista precisa da migração 23 no Supabase.</p>}
      {soon > 0 && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" data-testid="trials-alert">
          <Hourglass className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>{soon === 1 ? "1 teste termina" : `${soon} testes terminam`} em até 3 dias. É um bom momento para oferecer o plano.</span>
        </div>
      )}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-mist-200/70 p-1 sm:inline-grid" data-testid="trials-tabs">
          {tab("todos", "Todos", all.length)}
          {tab("vencendo", "Vencendo", soon)}
        </div>
        <form className="relative w-full sm:max-w-xs" role="search">
          <input type="hidden" name="f" value={f} />
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-graphite-500" strokeWidth={1.75} aria-hidden="true" />
          <input name="q" defaultValue={q} placeholder="Nome, e-mail ou oficina" className="h-11 w-full rounded-lg border border-mist-200 bg-white pl-9 pr-3 text-[15px]" />
        </form>
      </div>
      {rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-mist-200 bg-white px-6 py-12 text-center">
          <Hourglass className="mx-auto h-6 w-6 text-graphite-500" strokeWidth={1.75} aria-hidden="true" />
          <p className="mt-3 font-medium">{all.length ? "Nenhum teste com esse filtro." : "Ninguém em teste agora."}</p>
          <p className="mt-1 text-sm text-graphite-600">Dê um teste em Novo cliente ou na página do cliente (Duração: teste de 7, 15 ou 30 dias).</p>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2" data-testid="trials-list">
          {rows.map((t) => {
            const p = byUser.get(t.user_id);
            const text = trialOffer(t.full_name, t.plan_name, t.days_left, t.locale);
            return (
              <li key={t.user_id} className="min-w-0 rounded-xl border border-mist-200 bg-white p-5" data-testid="trial-item">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{t.workshop_name || t.full_name || displayLogin(t.email)}</p>
                    <p className="truncate text-sm text-graphite-600">{[t.workshop_name ? t.full_name : null, displayLogin(t.email)].filter(Boolean).join(" · ")}</p>
                  </div>
                  <Badge tone={daysTone(t.days_left)}>{daysText(t.days_left)}</Badge>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                  <div><dt className="text-xs text-graphite-500">Plano</dt><dd className="truncate">{t.plan_name ?? t.plan_id}</dd></div>
                  <div><dt className="text-xs text-graphite-500">Termina em</dt><dd className="tabular-nums">{fmt(t.ends_at)}</dd></div>
                  <div><dt className="text-xs text-graphite-500">Último acesso</dt><dd className="tabular-nums">{t.last_sign_in_at ? fmt(t.last_sign_in_at) : "Nunca entrou"}</dd></div>
                  <div><dt className="text-xs text-graphite-500">WhatsApp</dt><dd className="truncate tabular-nums">{t.phone || "Não informado"}</dd></div>
                </dl>
                {p && <div className="mt-3"><ProgressBar steps={progressSteps(p)} /></div>}
                <div className="mt-4 flex flex-wrap gap-2">
                  <a href={waLink(text, t.phone ?? undefined, t.country ?? undefined)} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#1F8F4E] px-3.5 text-sm font-medium text-white hover:bg-[#187540]" data-testid="trial-whatsapp">
                    <MessageCircle className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    Oferecer plano
                  </a>
                  <Link href={`/admin/usuarios/${t.user_id}`} className="inline-flex h-10 items-center rounded-lg border border-mist-200 px-3.5 text-sm font-medium hover:border-graphite-500">Abrir cliente</Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </AdminPage>
  );
}
