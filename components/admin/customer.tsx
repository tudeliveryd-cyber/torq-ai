"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Clock3, ImagePlus, KeyRound, MessageCircle, UserPlus, X } from "lucide-react";
import { shrinkLogo } from "@/components/workshop/logo-form";
import Link from "@/components/app/app-link";
import { Alert, Field, Input, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { CopyText } from "@/components/admin/copy-text";
import { waLink } from "@/lib/whatsapp";
import { createCustomer, newAccessLink, saveCustomerDraft, type AdminState } from "@/app/actions/admin";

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
function ShopFields({ logo, setLogo }: { logo: string; setLogo: (v: string) => void }) {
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
const DRAFT_KEY = "torq-admin-novo-cliente";

type PlanOpt = { id: string; label: string; specialties: string[] };

/** Plano que cobre exatamente as especialidades marcadas (ou o menor que cobre todas). */
function suggestPlan(plans: PlanOpt[], marked: string[]) {
  if (!marked.length) return "";
  const covers = plans.filter((p) => p.specialties.length && marked.every((m) => p.specialties.includes(m)));
  covers.sort((a, b) => a.specialties.length - b.specialties.length);
  return covers[0]?.id ?? "";
}

export type CustomerDraft = { id: string; data: Record<string, unknown> };

export function CreateCustomerForm({ plans, pending }: { plans: PlanOpt[]; pending?: CustomerDraft | null }) {
  const [draftId, setDraftId] = useState(pending?.id ?? "");
  const [mode, setMode] = useState<"email" | "username">(pending?.data.login_mode === "username" ? "username" : "email");
  const [saved, saveAction] = useActionState<AdminState & { draftId?: string }, FormData>(saveCustomerDraft, {});
  useEffect(() => {
    if (saved.ok && saved.draftId) {
      setDraftId(saved.draftId);
      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {}
    }
  }, [saved]);
  const [marked, setMarked] = useState<string[]>(["motos", "carros"]);
  const [plan, setPlan] = useState<string>(() => suggestPlan(plans, ["motos", "carros"]));
  const toggle = (v: string, on: boolean) => {
    const next = SPECS.map(([k]) => k).filter((k) => (k === v ? on : marked.includes(k)));
    setMarked(next);
    setPlan(suggestPlan(plans, next));
  };
  const [logo, setLogo] = useState("");
  const [state, action] = useActionState<AdminState & { n?: number }, FormData>(async (prev, fd) => {
    const res = await createCustomer(prev, fd);
    return { ...res, n: (prev.n ?? 0) + (res.ok ? 1 : 0) };
  }, {});

  // Rascunho no aparelho: se sair da tela (ou o celular recarregar ao escolher a foto), nada se perde. A senha não é guardada.
  const formRef = useRef<HTMLFormElement>(null);
  const [restored, setRestored] = useState(false);
  const ready = useRef(false);
  const save = () => {
    if (!ready.current || !formRef.current) return;
    const fd = new FormData(formRef.current);
    const draft: Record<string, string> = {};
    for (const [k, v] of fd.entries()) if (typeof v === "string" && k !== "password" && k !== "specialties" && k !== "logo_data") draft[k] = v;
    try {
      const filled = ["name", "email", "username", "phone", "shop_name", "shop_phone", "shop_city"].some((k) => draft[k]?.trim()) || !!logo;
      if (filled) localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...draft, specialties: marked, plan, logo }));
      else localStorage.removeItem(DRAFT_KEY);
    } catch {
      /* sem espaço ou modo privado: segue sem rascunho */
    }
  };
  useEffect(() => {
    try {
      const raw = pending ? null : localStorage.getItem(DRAFT_KEY);
      const d = pending ? pending.data : raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
      if (d && formRef.current) {
        for (const [k, v] of Object.entries(d)) {
          const el = formRef.current.elements.namedItem(k);
          if (typeof v === "string" && (el instanceof HTMLInputElement || el instanceof HTMLSelectElement) && el.type !== "checkbox") el.value = v;
        }
        if (Array.isArray(d.specialties)) setMarked(d.specialties.filter((x): x is string => typeof x === "string"));
        if (typeof d.plan === "string") setPlan(d.plan);
        if (d.login_mode === "username") setMode("username");
        if (typeof d.logo === "string") setLogo(d.logo);
        setRestored(true);
      }
    } catch {
      /* rascunho inválido: ignora */
    }
    ready.current = true;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- só na montagem
  useEffect(save, [marked, plan, logo, mode]);
  useEffect(() => {
    if (!state.n) return;
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {}
    setRestored(false);
    setDraftId("");
    setMode("email");
    setLogo("");
    setMarked(["motos", "carros"]);
    setPlan(suggestPlan(plans, ["motos", "carros"]));
  }, [state.n]); // eslint-disable-line react-hooks/exhaustive-deps
  const clearDraft = () => {
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {}
    formRef.current?.reset();
    setLogo("");
    setMarked(["motos", "carros"]);
    setPlan(suggestPlan(plans, ["motos", "carros"]));
    setMode("email");
    setRestored(false);
  };

  return (
    <div className="space-y-4">
      {restored && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-mist-200 bg-mist/50 px-4 py-2.5 text-sm" data-testid="draft-restored">
          <span>{pending ? "Continuando um cadastro pendente. Complete o que falta e crie a conta." : "Recuperamos o que você já tinha preenchido."}</span>
          <button type="button" onClick={clearDraft} className="font-medium text-brand">Limpar</button>
        </div>
      )}
      <form ref={formRef} onChange={save} onInput={save} action={action} key={state.n ?? 0} className="grid gap-4 sm:grid-cols-2" data-testid="create-customer">
        <Field label="Nome completo">
          <Input name="name" required minLength={2} maxLength={120} autoComplete="off" />
        </Field>
        <fieldset className="sm:col-span-2">
          <legend className="text-sm font-medium">Como o cliente vai entrar</legend>
          <input type="hidden" name="login_mode" value={mode} />
          <div className="mt-2 grid grid-cols-2 gap-1 rounded-xl bg-mist-200/70 p-1 sm:max-w-md" role="radiogroup">
            {([["email", "Com e-mail"], ["username", "Sem e-mail (usuário)"]] as const).map(([v, l]) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={mode === v}
                onClick={() => setMode(v)}
                className={`min-h-[44px] rounded-lg px-2 text-[13px] font-semibold ${mode === v ? "bg-white text-graphite shadow-[0_1px_2px_rgba(16,24,40,.08)]" : "text-graphite-600"}`}
                data-testid={`login-mode-${v}`}
              >
                {l}
              </button>
            ))}
          </div>
        </fieldset>
        <div className={mode === "email" ? "" : "hidden"}>
          <Field label="E-mail (vai ser o login)">
            <Input name="email" type="email" required={mode === "email"} maxLength={200} autoComplete="off" />
          </Field>
        </div>
        <div className={mode === "username" ? "" : "hidden"}>
          <Field label="Usuário" hint="Sem espaços nem acentos. Ex.: procar ou procar.santarita">
            <Input name="username" required={mode === "username"} minLength={3} maxLength={30} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} data-testid="customer-username" />
          </Field>
        </div>
        <Field
          label={mode === "username" ? "Senha" : "Senha (opcional)"}
          hint={mode === "username" ? "Obrigatória sem e-mail. Anote e entregue ao cliente junto com o usuário." : "Com senha, você já entra e mostra o sistema. Sem senha, o cliente recebe um link para criar a dele."}
        >
          <Input name="password" type="text" required={mode === "username"} minLength={8} maxLength={72} autoComplete="new-password" data-testid="customer-password" />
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
                <input type="checkbox" name="specialties" value={v} checked={marked.includes(v)} onChange={(e) => toggle(v, e.target.checked)} className="h-4 w-4 accent-brand" />
                {l}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-3 sm:col-span-2 sm:grid-cols-3">
          <Field label="Plano" hint="Escolhido sozinho pelas especialidades marcadas; pode trocar.">
            <Select name="plan" value={plan} onChange={(e) => setPlan(e.target.value)} data-testid="customer-plan">
              <option value="">Sem plano por enquanto</option>
              {plans.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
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
        <ShopFields logo={logo} setLogo={setLogo} />
        <input type="hidden" name="draft_id" value={draftId} />
        <div className="flex flex-col gap-2 sm:col-span-2 sm:flex-row">
          <SubmitButton>
            <UserPlus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            Criar conta
          </SubmitButton>
          <button
            type="submit"
            formAction={saveAction}
            formNoValidate
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-mist-200 bg-white px-4 text-sm font-semibold text-graphite hover:border-graphite-500"
            data-testid="save-pending"
          >
            <Clock3 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            {draftId ? "Atualizar pendente" : "Salvar como pendente"}
          </button>
        </div>
        <p className="text-xs text-graphite-500 sm:col-span-2">Falta algum dado? Salve como pendente e termine depois, de qualquer aparelho, em Usuários › Pendentes. A senha não é guardada.</p>
      </form>
      {saved.error && <Alert>{saved.error}</Alert>}
      {saved.ok && !state.ok && (
        <Alert tone="success">
          {saved.message} <Link href="/admin/usuarios/pendentes" className="font-medium underline">Ver pendentes</Link>
        </Alert>
      )}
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
