import { AdminPage } from "@/components/admin/ui";
import { AdminForm } from "@/components/admin/forms";
import { Field, Input, Select } from "@/components/ui/field";
import { updatePlan } from "@/app/actions/admin";
import { requireAdmin } from "@/lib/admin";
import type { Plan } from "@/lib/supabase/types";
import { formatPyg } from "@/lib/config/plans";
import { getPygRate } from "@/lib/currency";

export const metadata = { title: "Planos" };

export default async function PlansPage() {
  const { supabase } = await requireAdmin();
  const [{ data }, pyg] = await Promise.all([supabase.from("plans").select("*").order("sort_order"), getPygRate()]);
  const plans = (data ?? []) as Plan[];
  return (
    <AdminPage title="Planos" subtitle="Preços em dólares (US$). Limites vazios significam ilimitado (uso justo). As mudanças valem na hora para todos.">
      <div className="grid gap-5 lg:grid-cols-2">
        {plans.filter((p) => p.id !== "free").map((p) => (
          <section key={p.id} className="rounded-xl border border-mist-200 bg-white p-6">
            <h2 className="font-display text-lg font-bold tracking-wide">{p.name}</h2>
            <p className="mt-1 text-sm text-graphite-600" data-testid="plan-pyg">
              {pyg
                ? `No site: ${formatPyg(Number(p.price_monthly_usd), pyg.rate)}/mês · ${formatPyg(Number(p.price_yearly_usd), pyg.rate)}/ano`
                : "Sem cotação em Guaranis: o site mostra só US$ (configure em Configurações)."}
            </p>
            <AdminForm action={updatePlan} submitLabel="Salvar plano" className="mt-4 space-y-4">
              <input type="hidden" name="id" value={p.id} />
              <Field label="Nome"><Input name="name" defaultValue={p.name} maxLength={40} required /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Preço mensal (US$)"><Input name="price_monthly_usd" type="number" step="0.01" min="0" defaultValue={Number(p.price_monthly_usd)} disabled={p.id === "free"} /></Field>
                <Field label="Preço anual (US$)"><Input name="price_yearly_usd" type="number" step="0.01" min="0" defaultValue={Number(p.price_yearly_usd)} disabled={p.id === "free"} /></Field>
                <Field label="Consultas por mês"><Input name="monthly_queries" type="number" min="0" defaultValue={p.monthly_queries ?? ""} placeholder="ilimitado" /></Field>
                <Field label="Veículos na garagem"><Input name="max_vehicles" type="number" min="0" defaultValue={p.max_vehicles ?? ""} placeholder="ilimitado" /></Field>
                <Field label="Pessoas na equipe"><Input name="max_team_members" type="number" min="1" max="100" defaultValue={p.max_team_members} /></Field>
                <Field label="Segmento">
                  <Select name="segment" defaultValue={p.segment ?? "light"}>
                    <option value="light">Veículos leves</option>
                    <option value="heavy">Veículos pesados</option>
                  </Select>
                </Field>
              </div>
              {p.id === "free" && (
                <>
                  <input type="hidden" name="price_monthly_usd" value="0" />
                  <input type="hidden" name="price_yearly_usd" value="0" />
                </>
              )}
              <fieldset className="grid grid-cols-2 gap-2 text-sm">
                {([
                  ["allow_media", "Fotos e ditado", p.allow_media],
                  ["allow_reports", "Relatórios PDF", p.allow_reports],
                  ["allow_workshop", "Área da oficina", p.allow_workshop],
                  ["allow_heavy", "Veículos pesados", p.allow_heavy ?? false],
                  ["active", "Disponível para venda", p.active],
                ] as const).map(([name, label, checked]) => (
                  <label key={name} className="flex items-center gap-2">
                    <input type="checkbox" name={name} defaultChecked={checked} disabled={name === "active" && p.id === "free"} className="h-4 w-4 accent-[#8A12D6]" />
                    {label}
                  </label>
                ))}
              </fieldset>
              <fieldset className="text-sm">
                <legend className="mb-2 font-medium">Disponível para</legend>
                <div className="flex gap-5">
                  {([["mechanic", "Mecânico"], ["workshop", "Oficina"]] as const).map(([k, label]) => (
                    <label key={k} className="flex items-center gap-2">
                      <input type="checkbox" name={`type_${k}`} defaultChecked={!p.account_types?.length || p.account_types.includes(k)} className="h-4 w-4 accent-[#8A12D6]" />
                      {label}
                    </label>
                  ))}
                </div>
              </fieldset>
            </AdminForm>
          </section>
        ))}
      </div>
    </AdminPage>
  );
}
