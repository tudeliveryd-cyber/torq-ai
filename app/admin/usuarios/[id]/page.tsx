import { notFound } from "next/navigation";
import { AdminPage, Badge, Table, statusTone } from "@/components/admin/ui";
import { AdminForm, ConfirmAction } from "@/components/admin/forms";
import { BackLink } from "@/components/app/back-link";
import { Alert, Field, Input, Select } from "@/components/ui/field";
import { cancelPayment, cancelSubscriptionAdmin, grantPlan, recordPayment, resetUserData, setAccountType, setCustomerPassword, setSegment, setSpecialtiesAdmin, setSuspended } from "@/app/actions/admin";
import { AccessLinkForm } from "@/components/admin/customer";
import { planLabel } from "@/lib/plan-label";
import { displayLogin, isUsernameEmail } from "@/lib/login-id";
import { ProgressBar, StepList } from "@/components/admin/progress";
import { needsHelp, progressSteps, type ProgressRow } from "@/lib/customer-progress";
import { date, dateTime, methodLabel, money, num, paymentStatusLabel, requireAdmin, subscriptionStatusLabel } from "@/lib/admin";
import { isUuid } from "@/lib/validations/common";

export const metadata = { title: "Usuário" };

interface Detail {
  id: string;
  email: string;
  full_name: string;
  account_type: string;
  locale: string;
  plan_id: string;
  suspended: boolean;
  suspended_reason: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  is_admin: boolean;
  vehicles: number;
  conversations: number;
  replies_month: number;
  files: number;
  workshop: { id: string; name: string } | null;
}

export default async function UserDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string }> }) {
  const { id } = await params;
  const { ok } = await searchParams;
  if (!isUuid(id)) notFound();
  const { supabase, user: me } = await requireAdmin();
  const [{ data }, { data: subs }, { data: pays }, { data: seg }, { data: planRows }, { data: progRows }] = await Promise.all([
    supabase.rpc("admin_user_detail", { p_user: id }),
    supabase.from("subscriptions").select("*").eq("user_id", id).order("created_at", { ascending: false }),
    supabase.from("payments").select("*").eq("user_id", id).order("created_at", { ascending: false }),
    supabase.from("profiles").select("*").eq("id", id).maybeSingle(),
    supabase.from("plans").select("*").neq("id", "free").eq("active", true).order("sort_order"),
    supabase.rpc("admin_customer_progress", { p_users: [id] }),
  ]);
  // Planos da vitrine primeiro; os antigos aparecem marcados, para atender quem já assina
  const planOptions = ((planRows ?? []) as { id: string; name: string; public_listed?: boolean; specialties?: string[] | null }[])
    .sort((a, b) => Number(b.public_listed !== false) - Number(a.public_listed !== false))
    .map((p) => [p.id, p.public_listed === false ? `${p.name} (antigo)` : planLabel(p.name, p.specialties)] as const);
  const intervalLabel = (i: string) => (i === "year" ? "Anual" : i === "semester" ? "Semestral" : "Mensal");
  const segment = (seg as { segment?: string } | null)?.segment === "heavy" ? "heavy" : "light";
  // Especialidades (migração 16); sem a coluna, o admin mostra o seletor antigo de segmento.
  const specs = (seg as { specialties?: string[] | null } | null)?.specialties;
  const SPEC_LABELS: [string, string][] = [["motos", "Motos"], ["carros", "Carros"], ["caminhoes", "Caminhões"], ["maquinas", "Máquinas pesadas"]];
  if (!data) notFound();
  const u = data as Detail;
  const subscriptions = (subs ?? []) as { id: string; plan_id: string; billing_interval: string; status: string; current_period_end: string | null; cancel_at_period_end: boolean; provider: string }[];
  const payments = (pays ?? []) as { id: string; amount: number; currency: string; status: string; kind: string; method: string | null; reference: string | null; due_at: string | null; paid_at: string | null; created_at: string }[];
  const pendingPayments = payments.filter((p) => p.status === "pending");

  const progRow = ((progRows ?? []) as ProgressRow[])[0];
  const progress = progRow ? progressSteps(progRow) : null;
  return (
    <AdminPage title={u.full_name || displayLogin(u.email)} subtitle={isUsernameEmail(u.email) ? `Usuário: ${displayLogin(u.email)} (conta sem e-mail)` : u.email}>
      {ok === "pagamento" && <Alert tone="success">Pagamento confirmado e assinatura atualizada.</Alert>}
      <BackLink href="/admin/usuarios" label="Usuários" />

      {progress && (
        <section className="rounded-xl border border-mist-200 bg-white p-6" data-testid="progress-section">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-semibold">Andamento do cliente</h2>
              <p className="mt-0.5 text-sm text-graphite-600">{needsHelp(progress) ? "Está com poucos passos feitos: vale ligar e ajudar." : "Está usando bem o sistema."}</p>
            </div>
            <div className="w-full sm:w-64"><ProgressBar steps={progress} /></div>
          </div>
          <div className="mt-4"><StepList steps={progress} /></div>
        </section>
      )}

      <section className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-mist-200 bg-white p-6 lg:col-span-2">
          <div className="flex flex-wrap gap-2">
            <Badge tone="brand">{u.plan_id.toUpperCase()}</Badge>
            <Badge>{u.account_type === "workshop" ? "Oficina" : "Mecânico"}</Badge>
            {Array.isArray(specs) ? (
              <Badge>{SPEC_LABELS.filter(([v]) => specs.includes(v)).map(([, l]) => l).join(" · ")}</Badge>
            ) : (
              <Badge>{segment === "heavy" ? "Pesados (HEAVY)" : "Leves"}</Badge>
            )}
            {u.is_admin && <Badge tone="brand">Administrador</Badge>}
            {u.suspended && <Badge tone="bad">Suspenso</Badge>}
          </div>
          <dl className="mt-5 grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
            <div><dt className="text-graphite-500">Cadastro</dt><dd>{dateTime(u.created_at)}</dd></div>
            <div><dt className="text-graphite-500">Último acesso</dt><dd>{dateTime(u.last_sign_in_at)}</dd></div>
            <div><dt className="text-graphite-500">Idioma</dt><dd>{u.locale === "es" ? "Español" : "Português"}</dd></div>
            <div><dt className="text-graphite-500">Veículos</dt><dd className="tabular-nums">{num(u.vehicles)}</dd></div>
            <div><dt className="text-graphite-500">Conversas</dt><dd className="tabular-nums">{num(u.conversations)}</dd></div>
            <div><dt className="text-graphite-500">Consultas no mês</dt><dd className="tabular-nums">{num(u.replies_month)}</dd></div>
            <div><dt className="text-graphite-500">Arquivos</dt><dd className="tabular-nums">{num(u.files)}</dd></div>
            <div><dt className="text-graphite-500">Oficina</dt><dd>{u.workshop?.name ?? "—"}</dd></div>
          </dl>
          {u.suspended_reason && <p className="mt-4 text-sm text-red-700">Motivo da suspensão: {u.suspended_reason}</p>}
          <AdminForm action={setAccountType} submitLabel="Alterar tipo" variant="secondary" className="mt-6 flex flex-col gap-3 border-t border-mist-200 pt-5 sm:flex-row sm:items-end">
            <input type="hidden" name="user" value={u.id} />
            <Field label="Tipo de conta" hint="Define os planos disponíveis e o acesso à área da oficina.">
              <Select name="type" defaultValue={u.account_type === "workshop" ? "workshop" : "mechanic"}>
                <option value="mechanic">Mecânico</option>
                <option value="workshop">Oficina</option>
              </Select>
            </Field>
          </AdminForm>
          {Array.isArray(specs) ? (
            <AdminForm action={setSpecialtiesAdmin} submitLabel="Salvar especialidades" variant="secondary" className="mt-4 flex flex-col gap-3">
              <input type="hidden" name="user" value={u.id} />
              <fieldset data-testid="admin-specialties">
                <legend className="text-sm font-medium">Especialidades</legend>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {SPEC_LABELS.map(([v, l]) => (
                    <label key={v} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-mist-200 px-3 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand-soft/60">
                      <input type="checkbox" name="specialties" value={v} defaultChecked={specs.includes(v)} className="h-4 w-4 accent-brand" />
                      {l}
                    </label>
                  ))}
                </div>
                <p className="mt-2 text-xs text-graphite-500">Orientam as telas e a IA. O acesso continua sendo do plano: Caminhões e Máquinas exigem o TORQ HEAVY.</p>
              </fieldset>
            </AdminForm>
          ) : (
          <AdminForm action={setSegment} submitLabel="Alterar segmento" variant="secondary" className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
              <input type="hidden" name="user" value={u.id} />
              <Field label="Segmento" hint="Leves: START, PRO e BUSINESS. Pesados: TORQ HEAVY.">
                <Select name="segment" defaultValue={segment}>
                  <option value="light">Veículos leves</option>
                  <option value="heavy">Veículos pesados</option>
                </Select>
              </Field>
            </AdminForm>
          )}
        </div>

        <div className="rounded-xl border border-mist-200 bg-white p-6">
          <h2 className="font-semibold">{u.suspended ? "Reativar conta" : "Suspender conta"}</h2>
          <p className="mt-1 text-sm text-graphite-600">
            {u.suspended ? "O usuário volta a usar o sistema normalmente." : "Bloqueia o uso do assistente, fotos, ditado e relatórios. Os dados são mantidos."}
          </p>
          {u.id === me.id ? (
            <p className="mt-4 text-sm text-graphite-500">Esta é a sua conta.</p>
          ) : (
            <AdminForm action={setSuspended} submitLabel={u.suspended ? "Reativar" : "Suspender"} className="mt-4 space-y-3" variant={u.suspended ? "primary" : "secondary"}>
              <input type="hidden" name="user" value={u.id} />
              <input type="hidden" name="suspended" value={u.suspended ? "false" : "true"} />
              {!u.suspended && (
                <Field label="Motivo (visível ao usuário)">
                  <Input name="reason" maxLength={300} />
                </Field>
              )}
            </AdminForm>
          )}
        </div>
      </section>

      {pendingPayments.length > 0 && (
        <section className="rounded-xl border border-amber-200 bg-white p-6">
          <h2 className="font-semibold">Confirmar pagamento</h2>
          {pendingPayments.map((p) => (
            <div key={p.id} className="mt-4 rounded-lg border border-mist-200 p-4">
              <p className="text-sm">
                {p.kind === "renewal" ? "Renovação" : p.kind === "extra" ? "Diagnósticos extras" : "Assinatura"} · <strong>{money(Number(p.amount), p.currency)}</strong> · vencimento {date(p.due_at)}
              </p>
              <AdminForm action={recordPayment} submitLabel="Confirmar pagamento" okHref={`/admin/usuarios/${u.id}?ok=pagamento`} className="mt-3 grid gap-3 sm:grid-cols-5 sm:items-end">
                <input type="hidden" name="payment" value={p.id} />
                <Field label="Forma">
                  <Select name="method" defaultValue="transfer">
                    {["transfer", "qr", "pix", "cash", "card"].map((m) => <option key={m} value={m}>{methodLabel[m]}</option>)}
                  </Select>
                </Field>
                <Field label="Valor recebido">
                  <Input name="amount" type="number" step="0.01" min="0" defaultValue={Number(p.amount)} />
                </Field>
                <Field label="Moeda">
                  <Select name="currency" defaultValue={p.currency}>
                    {["USD", "PYG", "BRL"].map((c) => <option key={c}>{c}</option>)}
                  </Select>
                </Field>
                <Field label="Comprovante / referência">
                  <Input name="reference" maxLength={120} />
                </Field>
                <Field label="Data do pagamento">
                  <Input name="paidAt" type="date" defaultValue={new Date().toISOString().slice(0, 10)} />
                </Field>
              </AdminForm>
            </div>
          ))}
        </section>
      )}

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-mist-200 bg-white p-6" data-testid="access-section">
          <h2 className="font-semibold">Acesso do cliente</h2>
          {isUsernameEmail(u.email) ? (
            <p className="mt-1 text-sm text-graphite-600">Conta sem e-mail: entra com o usuário <b>{displayLogin(u.email)}</b> e a senha. Se esquecer, defina uma nova senha abaixo e passe ao cliente.</p>
          ) : (
            <>
              <p className="mt-1 text-sm text-graphite-600">Gera um link para o cliente criar ou trocar a senha, pronto para mandar pelo WhatsApp. Não abra o link você mesmo: ele entra na conta do cliente.</p>
              <div className="mt-4">
                <AccessLinkForm user={u.id} />
              </div>
            </>
          )}
          <AdminForm action={setCustomerPassword} submitLabel="Definir nova senha" variant="secondary" className="mt-5 space-y-3 border-t border-mist-200 pt-4" successText="Senha trocada.">
            <input type="hidden" name="user" value={u.id} />
            <Field label="Nova senha" hint="Mínimo 8 caracteres. Passe ao cliente.">
              <Input name="password" type="text" minLength={8} maxLength={72} required autoComplete="new-password" data-testid="set-password" />
            </Field>
          </AdminForm>
        </div>
        <div className="rounded-xl border border-red-200 bg-white p-6" data-testid="reset-section">
          <h2 className="font-semibold">Zerar dados da conta</h2>
          <p className="mt-1 text-sm text-graphite-600">Para limpar contas de teste. Apaga veículos, consultas, relatórios, fotos e gravações e, na oficina, clientes, ordens de serviço, agenda e fotos das ordens.</p>
          <p className="mt-1 text-sm text-graphite-600">Continuam: a conta, o plano, as cobranças e os dados da oficina (nome, logo e equipe). Não dá para desfazer.</p>
          <AdminForm action={resetUserData} submitLabel="Zerar dados" variant="secondary" className="mt-4 space-y-3" successText="Dados zerados.">
            <input type="hidden" name="user" value={u.id} />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="usage" defaultChecked className="h-4 w-4 accent-brand" />
              Zerar também o contador de consultas
            </label>
            <Field label="Para confirmar, escreva ZERAR">
              <Input name="confirm" autoComplete="off" required data-testid="reset-confirm" />
            </Field>
          </AdminForm>
        </div>
      </section>

      <section className="rounded-xl border border-mist-200 bg-white p-6">
        <h2 className="font-semibold">Alterar plano (cortesia ou acordo)</h2>
        <p className="mt-1 text-sm text-graphite-600">Encerra a assinatura atual e concede o plano sem cobrança pelo período escolhido. O teste de dias trava sozinho quando termina. Escolha Sem plano para remover o acesso.</p>
        <AdminForm action={grantPlan} submitLabel="Aplicar plano" className="mt-4 grid gap-3 sm:grid-cols-5 sm:items-end">
          <input type="hidden" name="user" value={u.id} />
          <Field label="Plano">
            <Select name="plan" defaultValue={u.plan_id}>
              {[...planOptions, ["free", "Sem plano (remover acesso)"] as const].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </Select>
          </Field>
          <Field label="Período">
            <Select name="interval" defaultValue="month">
              <option value="d7">Teste de 7 dias</option>
              <option value="d15">Teste de 15 dias</option>
              <option value="d30">Teste de 30 dias</option>
              <option value="month">Mensal</option>
              <option value="semester">Semestral</option>
              <option value="year">Anual</option>
            </Select>
          </Field>
          <Field label="Quantidade">
            <Input name="periods" type="number" min={1} max={36} defaultValue={1} />
          </Field>
          <Field label="Observação" className="sm:col-span-2">
            <Input name="note" maxLength={300} />
          </Field>
        </AdminForm>
      </section>

      <section>
        <h2 className="mb-3 font-semibold">Assinaturas</h2>
        <Table head={["Plano", "Período", "Situação", "Vence em", "Origem", ""]} empty={subscriptions.length ? undefined : "Nenhuma assinatura."}>
          {subscriptions.map((s) => (
            <tr key={s.id}>
              <td className="px-4 py-3 font-medium uppercase">{s.plan_id}</td>
              <td className="px-4 py-3">{intervalLabel(s.billing_interval)}</td>
              <td className="px-4 py-3">
                <Badge tone={statusTone(s.status)}>{subscriptionStatusLabel[s.status]}</Badge>
                {s.cancel_at_period_end && <span className="block text-xs text-graphite-500">cancela no fim do período</span>}
              </td>
              <td className="px-4 py-3">{date(s.current_period_end)}</td>
              <td className="px-4 py-3">{s.provider === "courtesy" ? "Cortesia" : s.provider === "manual" ? "Pagamento manual" : s.provider}</td>
              <td className="px-4 py-3 text-right">
                {["active", "past_due", "pending"].includes(s.status) && (
                  <ConfirmAction label="Cancelar" confirmLabel="Cancelar agora" danger action={cancelSubscriptionAdmin.bind(null, s.id, true)} />
                )}
              </td>
            </tr>
          ))}
        </Table>
      </section>

      <section>
        <h2 className="mb-3 font-semibold">Cobranças</h2>
        <Table head={["Data", "Tipo", "Valor", "Situação", "Forma", "Referência", ""]} empty={payments.length ? undefined : "Nenhuma cobrança."}>
          {payments.map((p) => (
            <tr key={p.id}>
              <td className="px-4 py-3 whitespace-nowrap">{date(p.paid_at ?? p.created_at)}</td>
              <td className="px-4 py-3">{p.kind === "renewal" ? "Renovação" : p.kind === "courtesy" ? "Cortesia" : p.kind === "extra" ? "Diagnósticos extras" : "Assinatura"}</td>
              <td className="px-4 py-3 tabular-nums">{money(Number(p.amount), p.currency)}</td>
              <td className="px-4 py-3"><Badge tone={statusTone(p.status)}>{paymentStatusLabel[p.status]}</Badge></td>
              <td className="px-4 py-3">{p.method ? methodLabel[p.method] : "—"}</td>
              <td className="px-4 py-3 text-graphite-600">{p.reference ?? "—"}</td>
              <td className="px-4 py-3 text-right">
                {p.status === "pending" && <ConfirmAction label="Cancelar cobrança" confirmLabel="Cancelar" danger action={cancelPayment.bind(null, p.id)} />}
              </td>
            </tr>
          ))}
        </Table>
      </section>
    </AdminPage>
  );
}
