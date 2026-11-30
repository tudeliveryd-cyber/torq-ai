import { MonitorPlay } from "lucide-react";
import { AdminPage, Badge } from "@/components/admin/ui";
import { AdminForm } from "@/components/admin/forms";
import { Field, Input, Select } from "@/components/ui/field";
import { createDemoAccount, findDemoUser, restoreDemoData, setCustomerPassword } from "@/app/actions/admin";
import { requireAdmin } from "@/lib/admin";
import { displayLogin } from "@/lib/login-id";

export const metadata = { title: "Demonstração" };
export const dynamic = "force-dynamic";

export default async function DemoPage() {
  await requireAdmin();
  const demo = await findDemoUser();
  let summary: { orders: number; clients: number; shop: string | null } | null = null;
  // Contagens pela chave do servidor (as tabelas da oficina são protegidas por oficina)
  const { adminClient } = await import("@/lib/supabase/admin");
  const supabase = adminClient();
  if (demo && supabase) {
    const { data: ws } = await supabase.from("workshops").select("id, name").eq("owner_id", demo.id).limit(1).maybeSingle();
    const [{ count: orders }, { count: clients }] = ws
      ? await Promise.all([
          supabase.from("service_orders").select("id", { count: "exact", head: true }).eq("workshop_id", ws.id),
          supabase.from("clients").select("id", { count: "exact", head: true }).eq("workshop_id", ws.id),
        ])
      : [{ count: 0 }, { count: 0 }];
    summary = { orders: orders ?? 0, clients: clients ?? 0, shop: ws?.name ?? null };
  }
  return (
    <AdminPage title="Demonstração" subtitle="Uma conta pronta, com oficina, clientes, ordens, agenda e diagnósticos de exemplo, para mostrar o sistema nas oficinas.">
      {demo ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="rounded-xl border border-mist-200 bg-white p-6" data-testid="demo-ready">
            <div className="flex items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-mist-200 text-graphite-600">
                <MonitorPlay className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="font-semibold">Conta de demonstração pronta</h2>
                <p className="mt-0.5 text-sm text-graphite-600">Entre no aplicativo com este usuário e a senha que você definiu.</p>
              </div>
            </div>
            <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-xs text-graphite-500">Usuário</dt><dd className="font-semibold" data-testid="demo-username">{displayLogin(demo.email)}</dd></div>
              <div><dt className="text-xs text-graphite-500">Plano</dt><dd><Badge tone="brand">BUSINESS TOTAL</Badge></dd></div>
              <div><dt className="text-xs text-graphite-500">Oficina</dt><dd className="truncate">{summary?.shop ?? "—"}</dd></div>
              <div><dt className="text-xs text-graphite-500">Agora tem</dt><dd className="tabular-nums">{summary?.orders ?? 0} ordens · {summary?.clients ?? 0} clientes</dd></div>
            </dl>
            <ul className="mt-5 space-y-1.5 text-sm text-graphite-600">
              <li>Use num aparelho só: a conta fica aberta em um aparelho por vez.</li>
              <li>Os clientes de exemplo não têm telefone: o WhatsApp abre sem mandar nada para ninguém.</li>
              <li>Depois de mostrar, toque em Restaurar para deixar tudo como antes.</li>
            </ul>
          </section>
          <section className="space-y-4">
            <div className="rounded-xl border border-mist-200 bg-white p-6">
              <h2 className="font-semibold">Restaurar dados de exemplo</h2>
              <p className="mt-1 text-sm text-graphite-600">Apaga o que foi criado durante a demonstração e coloca os dados de exemplo de novo. Usuário, senha, plano e logo continuam.</p>
              <AdminForm action={restoreDemoData} submitLabel="Restaurar dados" variant="secondary" className="mt-4 space-y-3" successText="Dados restaurados.">
                <span />
              </AdminForm>
            </div>
            <div className="rounded-xl border border-mist-200 bg-white p-6">
              <h2 className="font-semibold">Trocar a senha</h2>
              <AdminForm action={setCustomerPassword} submitLabel="Definir nova senha" variant="secondary" className="mt-3 space-y-3" successText="Senha trocada.">
                <input type="hidden" name="user" value={demo.id} />
                <Field label="Nova senha" hint="Mínimo 8 caracteres.">
                  <Input name="password" type="text" minLength={8} maxLength={72} required autoComplete="new-password" />
                </Field>
              </AdminForm>
            </div>
          </section>
        </div>
      ) : (
        <section className="max-w-xl rounded-xl border border-mist-200 bg-white p-6" data-testid="demo-create">
          <h2 className="font-semibold">Criar a conta de demonstração</h2>
          <p className="mt-1 text-sm text-graphite-600">Entra com usuário e senha (sem e-mail). Recebe o plano BUSINESS TOTAL por 1 ano, sem cobrança, e uma oficina com dados de exemplo.</p>
          <AdminForm action={createDemoAccount} submitLabel="Criar demonstração" className="mt-5 space-y-4" successText="Demonstração criada.">
            <Field label="Usuário" hint="Ex.: demo.torq (sem espaços nem acentos)">
              <Input name="username" defaultValue="demo.torq" required minLength={3} maxLength={30} autoCapitalize="none" autoCorrect="off" spellCheck={false} data-testid="demo-user" />
            </Field>
            <Field label="Senha" hint="Mínimo 8 caracteres. Só você vai usar.">
              <Input name="password" type="text" required minLength={8} maxLength={72} autoComplete="new-password" data-testid="demo-password" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Idioma do sistema">
                <Select name="locale" defaultValue="es">
                  <option value="es">Español</option>
                  <option value="pt">Português</option>
                </Select>
              </Field>
              <Field label="Nome da oficina">
                <Input name="shop_name" defaultValue="Taller San Miguel" maxLength={120} />
              </Field>
            </div>
          </AdminForm>
        </section>
      )}
    </AdminPage>
  );
}
