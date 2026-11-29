import { AdminPage } from "@/components/admin/ui";
import { AdminForm } from "@/components/admin/forms";
import { Field, Input, Select } from "@/components/ui/field";
import { updatePlan, updateQuotaPack } from "@/app/actions/admin";
import { requireAdmin } from "@/lib/admin";
import type { Plan } from "@/lib/supabase/types";
import { formatPyg } from "@/lib/config/plans";
import { getPygRate } from "@/lib/currency";

export const metadata = { title: "Planos" };

export default async function PlansPage() {
  const { supabase } = await requireAdmin();
  const [{ data }, pyg, { data: packRows }] = await Promise.all([
    supabase.from("plans").select("*").order("sort_order"),
    getPygRate(),
    supabase.from("quota_packs").select("*").order("sort_order"),
  ]);
  const packs = (packRows ?? []) as { id: string; name: string; diagnoses: number; price_usd: number; active: boolean }[];
  // Planos da vitrine primeiro; depois os antigos (só para quem já assina)
  const plans = ((data ?? []) as Plan[]).sort((a, b) => Number(b.public_listed !== false) - Number(a.public_listed !== false) || a.sort_order - b.sort_order);
  const hasListed = plans.some((p) => p.public_listed !== undefined);
  const specNames: Record<string, string> = { motos: "Motos", carros: "Carros", caminhoes: "Caminhões", maquinas: "Máquinas" };
  return (
    <AdminPage title="Planos" subtitle="Preços em dólares (US$). Nos planos novos, o semestral (5,5 mensalidades) e o anual (10 mensalidades) são calculados sozinhos a partir do mensal. Limites vazios significam ilimitado (uso justo).">
      <div className="grid gap-5 lg:grid-cols-2">
        {plans.filter((p) => p.id !== "free").map((p) => (
          <section key={p.id} className="rounded-xl border border-mist-200 bg-white p-6" data-testid={`admin-plan-${p.id}`}>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-bold tracking-wide">{p.name}</h2>
              {p.public_listed === false && <span className="rounded bg-mist px-2 py-0.5 text-xs font-medium text-graphite-600">Antigo · só clientes atuais</span>}
            </div>
            {p.specialties?.length ? <p className="mt-1 text-xs text-graphite-500">Especialidades: {p.specialties.map((s) => specNames[s] ?? s).join(", ")}</p> : null}
            <p className="mt-1 text-sm text-graphite-600" data-testid="plan-pyg">
              {p.auto_pricing
                ? `US$ ${Number(p.price_monthly_usd).toFixed(2)}/mês · US$ ${Number(p.price_semiannual_usd ?? 0).toFixed(2)}/semestre · US$ ${Number(p.price_yearly_usd).toFixed(2)}/ano`
                : `US$ ${Number(p.price_monthly_usd).toFixed(2)}/mês · US$ ${Number(p.price_yearly_usd).toFixed(2)}/ano`}
              {pyg ? ` · Gs. pela cotação: ${formatPyg(Number(p.price_monthly_usd), pyg.rate)}/mês` : " · sem cotação em Guaranis (configure em Configurações)"}
            </p>
            <AdminForm action={updatePlan} submitLabel="Salvar plano" className="mt-4 space-y-4">
              <input type="hidden" name="id" value={p.id} />
              {hasListed && <input type="hidden" name="has_listed" value="1" />}
              <Field label="Nome"><Input name="name" defaultValue={p.name} maxLength={40} required /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Preço mensal (US$)"><Input name="price_monthly_usd" type="number" step="0.01" min="0" defaultValue={Number(p.price_monthly_usd)} disabled={p.id === "free"} /></Field>
                {p.auto_pricing ? (
                  <Field label="Anual (automático)"><Input name="price_yearly_usd" type="number" defaultValue={Number(p.price_yearly_usd)} readOnly className="bg-mist/60" /></Field>
                ) : (
                  <Field label="Preço anual (US$)"><Input name="price_yearly_usd" type="number" step="0.01" min="0" defaultValue={Number(p.price_yearly_usd)} disabled={p.id === "free"} /></Field>
                )}
                <Field label={p.quota_unit === "diagnosis" ? "Diagnósticos por mês" : "Consultas (respostas) por mês"}><Input name="monthly_queries" type="number" min="0" defaultValue={p.monthly_queries ?? ""} placeholder="ilimitado" /></Field>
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
                  ["active", "Ativo (clientes usam e renovam)", p.active],
                  ...(hasListed ? [["public_listed", "Aparece na página de preços", p.public_listed !== false] as const] : []),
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
      {packs.length > 0 && (
        <div className="mt-8">
          <h2 className="font-display text-lg font-bold tracking-wide">Diagnósticos extras</h2>
          <p className="mt-1 text-sm text-graphite-600">Pacotes avulsos para os planos novos. Valem até o fim do ciclo do cliente e não têm cobrança automática: confirme o pagamento em Cobranças. Mudanças valem só para pedidos novos.</p>
          <div className="mt-4 grid gap-5 lg:grid-cols-2">
            {packs.map((k) => (
              <section key={k.id} className="rounded-xl border border-mist-200 bg-white p-6" data-testid={`admin-pack-${k.id}`}>
                <AdminForm action={updateQuotaPack} submitLabel="Salvar pacote" className="space-y-4">
                  <input type="hidden" name="id" value={k.id} />
                  <Field label="Nome"><Input name="name" defaultValue={k.name} maxLength={60} required /></Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Diagnósticos"><Input name="diagnoses" type="number" min="1" step="1" defaultValue={k.diagnoses} required /></Field>
                    <Field label="Preço (US$)"><Input name="price_usd" type="number" min="0.01" step="0.01" defaultValue={Number(k.price_usd)} required /></Field>
                  </div>
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={k.active} /> Disponível para compra</label>
                </AdminForm>
              </section>
            ))}
          </div>
        </div>
      )}
    </AdminPage>
  );
}
