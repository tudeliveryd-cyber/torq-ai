"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { keepForm } from "@/lib/use-keep-form";
import { Alert, Field, Input, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { CopyText } from "@/components/admin/copy-text";
import { createAccess } from "@/app/actions/sales-access";
import { waLink } from "@/lib/whatsapp";

type State = { ok?: boolean; error?: string; message?: string; link?: string; waText?: string; waPhone?: string; login?: string; centralUrl?: string };
const OTHER = [["vitrix", "Vitrix (catálogo)"], ["guia", "Guía de Santa Rita"], ["agenda", "Agenda"], ["caixa", "Caixa de Entregas"], ["pulpito", "Meu Púlpito"], ["igreja", "Igrejas"]] as const;

/** Painel Araújo Tech › Criar acesso: escolhe o sistema e cria o cliente lá, já com valor e vencimento. */
export function CreateAccessForm({ plans, defaultDue, direct = false, ramos = [], guiaCats = [] }: { plans: { id: string; name: string }[]; defaultDue: string; direct?: boolean; ramos?: { id: string; name: string }[]; guiaCats?: { k: string; n: string }[] }) {
  const router = useRouter();
  const [system, setSystem] = useState("torq");
  const [state, action, busy] = useActionState<State, FormData>(async (p, fd) => {
    const r = await createAccess(p, fd);
    if (r.ok) router.refresh();
    return r;
  }, {});
  return (
    <div className="space-y-4">
      <form onSubmit={keepForm(action)} className="grid gap-3 sm:grid-cols-2" data-testid="access-form">
        <Field label="Sistema" className="sm:col-span-2">
          <Select name="system" value={system} onChange={(e) => setSystem(e.target.value)} data-testid="access-system">
            <option value="torq">TORQ AI</option>
            {OTHER.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
        </Field>
        {system !== "torq" ? (
          <>
            <Field label="Nome do cliente"><Input name="business" required maxLength={120} placeholder="Pizzaria Bella" /></Field>
            <Field label="Contato"><Input name="owner" maxLength={120} placeholder="Ana" /></Field>
            <Field label="WhatsApp"><Input name="phone" inputMode="tel" maxLength={30} placeholder="0982 000 000" /></Field>
            <Field label="Cidade"><Input name="city" maxLength={80} placeholder="Santa Rita" /></Field>
            <Field label="Valor por mês (Gs.)"><Input name="amount" inputMode="numeric" pattern="[0-9]*" placeholder="150000" /></Field>
            <Field label="Primeiro vencimento" hint="Até esse dia é grátis. Depois vence todo mês nesse dia."><Input name="first_due" type="date" required defaultValue={defaultDue} /></Field>
            {system === "vitrix" && ramos.length > 0 && (
              <Field label="Ramo do catálogo" hint="O catálogo já nasce com categorias e produtos de exemplo desse ramo.">
                <Select name="ramo" defaultValue="restaurante" data-testid="access-ramo">
                  {ramos.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </Select>
              </Field>
            )}
            {system === "guia" && guiaCats.length > 0 && (
              <Field label="Categoria na Guía">
                <Select name="guia_cat" defaultValue="serv" data-testid="access-guia-cat">
                  {guiaCats.map((g) => <option key={g.k} value={g.k}>{g.n}</option>)}
                </Select>
              </Field>
            )}
            <p className="text-xs text-graphite-500 sm:col-span-2" data-testid="access-central-note">
              {direct
                ? system === "vitrix" ? "O catálogo é criado na hora, com o login do dono. Você recebe o usuário e a senha provisória para mandar ao cliente." : "O cliente é criado na hora na Central e no Painel, sem precisar abrir a Central."
                : "O cliente entra no painel na hora, e a Central abre com o cadastro preenchido: lá você só confere e toca em Registrar."}
            </p>
            <div className="flex items-end sm:col-span-2">
              <SubmitButton disabled={busy} data-testid="access-submit">Criar acesso</SubmitButton>
            </div>
          </>
        ) : (
          <>
            <Field label="Nome da oficina"><Input name="business" required maxLength={120} placeholder="Taller Carlos" /></Field>
            <Field label="Nome do dono"><Input name="owner" maxLength={120} placeholder="Carlos" /></Field>
            <Field label="E-mail ou usuário" hint="Sem e-mail, use um usuário (ex.: tallercarlos) e defina a senha."><Input name="login" required maxLength={200} autoCapitalize="none" placeholder="carlos@gmail.com" /></Field>
            <Field label="Senha (opcional)" hint="Com e-mail e sem senha, você recebe um link para o cliente criar a dele."><Input name="password" type="text" minLength={8} maxLength={72} autoComplete="off" /></Field>
            <Field label="WhatsApp"><Input name="phone" inputMode="tel" maxLength={30} placeholder="0982 000 000" /></Field>
            <Field label="Cidade"><Input name="city" maxLength={80} placeholder="Santa Rita" /></Field>
            <Field label="Plano">
              <Select name="plan" required defaultValue={plans[0]?.id}>
                {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </Select>
            </Field>
            <Field label="Atende">
              <Select name="specialty" defaultValue="carros">
                <option value="carros">Carros</option>
                <option value="motos">Motos</option>
                <option value="caminhoes">Caminhões</option>
                <option value="maquinas">Máquinas</option>
              </Select>
            </Field>
            <Field label="Valor por mês (Gs.)"><Input name="amount" inputMode="numeric" pattern="[0-9]*" placeholder="250000" /></Field>
            <Field label="Primeiro vencimento" hint="Até esse dia o acesso é liberado (dias grátis). Depois vence todo mês nesse dia."><Input name="first_due" type="date" required defaultValue={defaultDue} /></Field>
            <Field label="Idioma do cliente">
              <Select name="locale" defaultValue="es">
                <option value="es">Espanhol</option>
                <option value="pt">Português</option>
              </Select>
            </Field>
            <div className="flex items-end sm:col-span-2">
              <SubmitButton disabled={busy} data-testid="access-submit">Criar acesso</SubmitButton>
            </div>
          </>
        )}
      </form>
      {state.error && <Alert>{state.error}</Alert>}
      {state.ok && state.message && <Alert tone="success"><span data-testid="access-ok">{state.message}</span></Alert>}
      {state.centralUrl && (
        <a href={state.centralUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center rounded-lg bg-brand px-4 text-sm font-semibold text-white" data-testid="access-central">
          Abrir a Central e registrar
        </a>
      )}
      {state.waText && (
        <div className="space-y-2 rounded-lg border border-mist-200 bg-mist/40 p-3" data-testid="access-link-result">
          <p className="text-xs font-medium text-graphite-600">{state.link ? (state.login && state.link.includes("araujotechsistemas") ? "Mande o acesso para o cliente:" : "Mande para o cliente criar a senha:") : "Avise o cliente:"}</p>
          {state.link && <p className="break-all rounded-md bg-white px-3 py-2 text-xs">{state.link}</p>}
          <div className="flex flex-wrap gap-2">
            <a href={waLink(state.waText, state.waPhone, "PY")} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#1F8F4E] px-3.5 text-sm font-medium text-white" data-testid="access-wa">
              <MessageCircle className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Enviar por WhatsApp
            </a>
            {state.link && <CopyText text={state.link} label="Copiar link" />}
          </div>
        </div>
      )}
    </div>
  );
}
