"use client";

import { useActionState, useState } from "react";
import { ImagePlus, KeyRound, MessageCircle, UserPlus, X } from "lucide-react";
import { shrinkLogo } from "@/components/workshop/logo-form";
import Link from "@/components/app/app-link";
import { Alert, Field, Input, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { CopyText } from "@/components/admin/copy-text";
import { waLink } from "@/lib/whatsapp";
import { createCustomer, newAccessLink, type AdminState } from "@/app/actions/admin";

const SPECS: [string, string][] = [["motos", "Motos"], ["carros", "Carros"], ["caminhoes", "Caminhões"], ["maquinas", "Máquinas pesadas"]];

/** Link pronto para o cliente criar a senha: copiar ou mandar pelo WhatsApp. */
function AccessResult({ state }: { state: AdminState }) {
  if (!state.link || !state.waText) return null;
  return (
    <div className="space-y-3 rounded-lg border border-mist-200 bg-mist/40 p-4" data-testid="access-result">
      <p className="text-sm font-medium">Link para o cliente criar a senha</p>
      <p className="break-all rounded-md bg-white px-3 py-2 text-xs text-graphite-600" data-testid="access-link">{state.link}</p>
      <div className="flex flex-wrap gap-2">
        <a
          href={waLink(state.waText, state.waPhone, state.waCountry)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#1F8F4E] px-3.5 text-sm font-medium text-white hover:bg-[#187540]"
          data-testid="access-whatsapp"
        >
          <MessageCircle className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          Enviar por WhatsApp
        </a>
        <CopyText text={state.waText} label="Copiar mensagem" testId="access-copy" />
      </div>
      <p className="text-xs text-graphite-500">O link vale uma vez e vence depois de algum tempo. Se vencer, gere outro na página do cliente, ou ele usa “Esqueci minha senha” com o e-mail dele.</p>
    </div>
  );
}

/** Dados da oficina (nome, telefone, cidade e logo) para já entregar a conta pronta. */
function ShopFields() {
  const [logo, setLogo] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  return (
    <fieldset className="grid gap-4 rounded-lg border border-mist-200 p-4 sm:col-span-2 sm:grid-cols-2" data-testid="shop-fields">
      <legend className="px-1 text-sm font-semibold">Oficina (opcional)</legend>
      <p className="-mt-1 text-xs text-graphite-500 sm:col-span-2">Só para conta do tipo Oficina com plano que inclui a área do taller. O nome e o logo aparecem nos PDFs e no orçamento por WhatsApp.</p>
      <Field label="Nome da oficina">
        <Input name="shop_name" maxLength={120} autoComplete="off" data-testid="shop-name" />
      </Field>
      <Field label="Telefone da oficina">
        <Input name="shop_phone" type="tel" maxLength={30} autoComplete="off" />
      </Field>
      <Field label="Cidade">
        <Input name="shop_city" maxLength={80} autoComplete="off" />
      </Field>
      <div>
        <span className="mb-1.5 block text-sm font-medium">Logo da oficina</span>
        <input type="hidden" name="logo_data" value={logo} />
        {logo ? (
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={logo} alt="Logo" className="h-14 w-24 rounded-md border border-mist-200 bg-white object-contain p-1" data-testid="shop-logo-preview" />
            <button type="button" onClick={() => setLogo("")} className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-mist-200 px-3 text-sm text-graphite-600">
              <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              Trocar
            </button>
          </div>
        ) : (
          <label className="flex h-11 cursor-pointer items-center gap-2 rounded-lg border border-mist-200 bg-white px-3 text-sm font-medium hover:border-graphite-500">
            <ImagePlus className="h-4 w-4 text-graphite-500" strokeWidth={1.75} aria-hidden="true" />
            {busy ? "Preparando…" : "Escolher imagem"}
            <input
              type="file"
              accept="image/png,image/jpeg,image/*"
              className="sr-only"
              data-testid="shop-logo-file"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setBusy(true);
                setErr(false);
                try {
                  setLogo(await shrinkLogo(f));
                } catch {
                  setErr(true);
                } finally {
                  setBusy(false);
                }
              }}
            />
          </label>
        )}
        {err && <span className="mt-1.5 block text-xs text-red-700">Não foi possível ler esta imagem. Tente outra foto.</span>}
      </div>
    </fieldset>
  );
}

/** Criar a conta de um cliente sem ele precisar se cadastrar. */
export function CreateCustomerForm({ plans }: { plans: (readonly [string, string])[] }) {
  const [state, action] = useActionState<AdminState & { n?: number }, FormData>(async (prev, fd) => {
    const res = await createCustomer(prev, fd);
    return { ...res, n: (prev.n ?? 0) + (res.ok ? 1 : 0) };
  }, {});
  return (
    <div className="space-y-4">
      <form action={action} key={state.n ?? 0} className="grid gap-4 sm:grid-cols-2" data-testid="create-customer">
        <Field label="Nome completo">
          <Input name="name" required minLength={2} maxLength={120} autoComplete="off" />
        </Field>
        <Field label="E-mail (vai ser o usuário)">
          <Input name="email" type="email" required maxLength={200} autoComplete="off" />
        </Field>
        <Field label="Senha (opcional)" hint="Com senha, você já entra e mostra o sistema. Sem senha, o cliente recebe um link para criar a dele.">
          <Input name="password" type="text" minLength={8} maxLength={72} autoComplete="new-password" data-testid="customer-password" />
        </Field>
        <Field label="WhatsApp do cliente (opcional)" hint="Para abrir a conversa já com o número.">
          <Input name="phone" type="tel" maxLength={30} autoComplete="off" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="País">
            <Select name="country" defaultValue="PY">
              <option value="PY">Paraguai</option>
              <option value="BR">Brasil</option>
              <option value="AR">Argentina</option>
              <option value="UY">Uruguai</option>
              <option value="BO">Bolívia</option>
            </Select>
          </Field>
          <Field label="Idioma">
            <Select name="locale" defaultValue="es">
              <option value="es">Español</option>
              <option value="pt">Português</option>
            </Select>
          </Field>
        </div>
        <Field label="Tipo de conta">
          <Select name="type" defaultValue="workshop">
            <option value="workshop">Oficina</option>
            <option value="mechanic">Mecânico</option>
          </Select>
        </Field>
        <fieldset>
          <legend className="text-sm font-medium">Especialidades</legend>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {SPECS.map(([v, l]) => (
              <label key={v} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-mist-200 px-3 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand-soft/60">
                <input type="checkbox" name="specialties" value={v} defaultChecked={v === "motos" || v === "carros"} className="h-4 w-4 accent-brand" />
                {l}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-3 sm:col-span-2 sm:grid-cols-3">
          <Field label="Plano">
            <Select name="plan" defaultValue="">
              <option value="">Sem plano por enquanto</option>
              {plans.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </Select>
          </Field>
          <Field label="Duração" hint="O teste trava sozinho quando termina.">
            <Select name="interval" defaultValue="d15" data-testid="customer-duration">
              <option value="d7">Teste de 7 dias</option>
              <option value="d15">Teste de 15 dias</option>
              <option value="d30">Teste de 30 dias</option>
              <option value="month">Mensal</option>
              <option value="semester">Semestral</option>
              <option value="year">Anual</option>
            </Select>
          </Field>
          <Field label="Quantidade" hint="Só para mensal, semestral ou anual.">
            <Input name="periods" type="number" min={1} max={36} defaultValue={1} />
          </Field>
        </div>
        <ShopFields />
        <div className="sm:col-span-2">
          <SubmitButton>
            <UserPlus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            Criar conta
          </SubmitButton>
        </div>
      </form>
      {state.error && <Alert>{state.error}</Alert>}
      {state.ok && (
        <Alert tone="success">
          {state.message}{" "}
          {state.userId && <Link href={`/admin/usuarios/${state.userId}`} className="font-medium underline">Abrir cliente</Link>}
        </Alert>
      )}
      <AccessResult state={state} />
    </div>
  );
}

/** Gera um novo link de acesso para o cliente. */
export function AccessLinkForm({ user }: { user: string }) {
  const [state, action] = useActionState<AdminState, FormData>(newAccessLink, {});
  return (
    <div className="space-y-3">
      <form action={action}>
        <input type="hidden" name="user" value={user} />
        <SubmitButton variant="secondary" data-testid="access-generate">
          <KeyRound className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          Gerar link de acesso
        </SubmitButton>
      </form>
      {state.error && <Alert>{state.error}</Alert>}
      <AccessResult state={state} />
    </div>
  );
}
