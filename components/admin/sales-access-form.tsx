"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { Alert, Field, Input, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { CopyText } from "@/components/admin/copy-text";
import { createAccess, uploadGuiaImage } from "@/app/actions/sales-access";
import { emptyGuiaImgs, GuiaFields, type GuiaCatOpt, type GuiaImgs } from "@/components/admin/sales-guia-fields";
import { resizeImage } from "@/lib/img-resize";
import { BillingStart } from "@/components/admin/sales-billing-start";
import { waLink } from "@/lib/whatsapp";

type State = { ok?: boolean; error?: string; message?: string; link?: string; waText?: string; waPhone?: string; login?: string; centralUrl?: string };
const SYS_OF: Record<string, string> = { vitrix: "catalogo", guia: "guia", agenda: "agenda", caixa: "caja", pulpito: "pulpito", igreja: "iglesia" };
const fmtGs = (n: number) => `Gs. ${n.toLocaleString("es-PY")}`;
/* Tipos da ficha na Guía, como no Registro rápido da Central (preço padrão se a Central não mandar os planos) */
const GUIA_TIPOS = [
  { k: "pres", n: "Presença", price: 200000, d: "Ficha completa, página e link para o Instagram." },
  { k: "rec", n: "Recomendado", price: 400000, d: "Selo, Negócios em destaque e primeiro na categoria." },
  { k: "port", n: "Capa (slider)", price: 750000, d: "Tudo do Recomendado e o anúncio no slider. Cadastre o banner em Publicidade da Guía, na Central." },
  { k: "td", n: "Aliado Tu Delivery", price: 0, d: "Selo Aliado Tu Delivery e Recomendado, grátis. Sem mensalidade nem comissão; não entra na cobrança." },
] as const;
type GuiaTipo = (typeof GUIA_TIPOS)[number]["k"];
const guiaPkOf = (n: string) => { const t = n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); return /portad|capa/.test(t) ? "port" : /recom/.test(t) ? "rec" : /presen/.test(t) ? "pres" : null; };
const OTHER = [["vitrix", "Vitrix (catálogo)"], ["guia", "Guía de Santa Rita"], ["agenda", "Agenda"], ["caixa", "Caixa de Entregas"], ["pulpito", "Meu Púlpito"], ["igreja", "Igrejas"]] as const;

/** Painel Araújo Tech › Criar acesso: escolhe o sistema e cria o cliente lá, já com valor e vencimento. */
export function CreateAccessForm({ plans, defaultDue, today, direct = false, ramos = [], guiaCats = [], centralPlans = [], reps = [] }: {
  plans: { id: string; name: string }[]; defaultDue: string; today: string; direct?: boolean; ramos?: { id: string; name: string }[];
  guiaCats?: GuiaCatOpt[]; centralPlans?: { id: string; n: string; price: number; sys: string }[]; reps?: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [system, setSystem] = useState("torq");
  const [ramo, setRamo] = useState("restaurante");
  const [planId, setPlanId] = useState("");
  const [amount, setAmount] = useState("");
  const [guiaTipo, setGuiaTipo] = useState<GuiaTipo>("pres");
  const [imgs, setImgs] = useState<GuiaImgs>(emptyGuiaImgs);
  const [vLogo, setVLogo] = useState("");
  const [upload, setUpload] = useState<{ busy?: string; error?: string }>({});
  const [state, action, busy] = useActionState<State, FormData>(async (p, fd) => {
    const r = await createAccess(p, fd);
    if (r.ok) { router.refresh(); setImgs(emptyGuiaImgs()); setVLogo(""); }
    return r;
  }, {});
  const sysPlans = direct ? centralPlans.filter((p) => p.sys === SYS_OF[system]) : [];
  const guiaPlanOf = (k: GuiaTipo) => (k === "td" ? undefined : centralPlans.find((p) => p.sys === "guia" && guiaPkOf(p.n) === k));
  const pickGuiaTipo = (k: GuiaTipo) => {
    setGuiaTipo(k);
    const cp = guiaPlanOf(k);
    setPlanId(cp?.id ?? "");
    setAmount(k === "td" ? "0" : String(cp?.price || GUIA_TIPOS.find((t) => t.k === k)!.price));
  };
  const guiaPick = system === "guia" && direct;
  const aliado = guiaPick && guiaTipo === "td";
  const pickSystem = (v: string) => {
    setSystem(v);
    if (v === "guia" && direct) { setGuiaTipo("pres"); const cp = guiaPlanOf("pres"); setPlanId(cp?.id ?? ""); setAmount(String(cp?.price || 200000)); return; }
    const first = direct ? centralPlans.find((p) => p.sys === SYS_OF[v]) : undefined;
    setPlanId(first?.id ?? "");
    setAmount(first?.price ? String(first.price) : "");
  };
  const pickPlan = (id: string) => {
    const was = sysPlans.find((p) => p.id === planId);
    setPlanId(id);
    const p = sysPlans.find((x) => x.id === id);
    if (p && (!amount || (was && amount === String(was.price)))) setAmount(String(p.price || ""));
  };
  // Envia sem limpar o formulário; na Guía, antes sobe as fotos grandes (uma por vez, para não passar do limite)
  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    if (system === "guia" && direct) {
      setUpload({ busy: "Subindo as fotos…" });
      const up = async (kind: "lh" | "pc" | "gl", v: string) => {
        if (!v) return "";
        const r = await uploadGuiaImage(kind, v);
        if (!r.ref) throw new Error(r.error ?? "Não deu para subir a foto.");
        return r.ref;
      };
      try {
        fd.set("g_lg", imgs.lg); fd.set("g_ph", imgs.ph);
        fd.set("g_lgh", await up("lh", imgs.lgh));
        fd.set("g_phh", await up("pc", imgs.phh));
        const gl: string[] = [];
        for (const v of imgs.gl) gl.push(await up("gl", v));
        fd.set("g_gl", JSON.stringify(gl));
      } catch (err) {
        setUpload({ error: err instanceof Error ? err.message : "Não deu para subir as fotos." });
        return;
      }
      setUpload({});
    }
    if (system === "vitrix") fd.set("v_logo", vLogo);
    startTransition(() => action(fd));
  };
  const working = busy || !!upload.busy;
  return (
    <div className="space-y-4">
      <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-2" data-testid="access-form">
        {reps.length > 0 && (
          <Field label="Vendedor" className="sm:col-span-2" hint="Quem vendeu: a comissão dele sai das mensalidades pagas deste cliente.">
            <Select name="rep_id" defaultValue="" data-testid="access-rep">
              <option value="">Venda direta da empresa (sem vendedor)</option>
              {reps.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </Select>
          </Field>
        )}
        <Field label="Sistema" className="sm:col-span-2">
          <Select name="system" value={system} onChange={(e) => pickSystem(e.target.value)} data-testid="access-system">
            <option value="torq">TORQ AI</option>
            {OTHER.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
        </Field>
        {system !== "torq" ? (
          <>
            <Field label={system === "guia" ? "Nome do negócio (como aparece na Guía)" : "Nome do cliente"}><Input name="business" required maxLength={120} placeholder="Pizzaria Bella" data-testid="access-business" /></Field>
            <Field label="Contato (quem paga)"><Input name="owner" maxLength={120} placeholder="Ana" /></Field>
            <Field label="WhatsApp do contato"><Input name="phone" inputMode="tel" maxLength={30} placeholder="0982 000 000" data-testid="access-phone" /></Field>
            <Field label="Cidade"><Input name="city" maxLength={80} placeholder="Santa Rita" /></Field>
            {guiaPick && (
              <Field label="Tipo na Guía" className="sm:col-span-2" hint={GUIA_TIPOS.find((t) => t.k === guiaTipo)!.d}>
                <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Tipo na Guía">
                  {GUIA_TIPOS.map((t) => (
                    <button key={t.k} type="button" role="radio" aria-checked={guiaTipo === t.k} onClick={() => pickGuiaTipo(t.k)} data-testid={`guia-tipo-${t.k}`}
                      className={`h-9 rounded-lg border px-3 text-sm ${guiaTipo === t.k ? "border-brand bg-brand text-white" : "border-mist-200"}`}>
                      {t.n}{t.k !== "td" ? ` · ${fmtGs(guiaPlanOf(t.k)?.price || t.price)}` : " · grátis"}
                    </button>
                  ))}
                </div>
                <input type="hidden" name="g_pk" value={guiaTipo} />
                {planId && <input type="hidden" name="plan_id" value={planId} />}
              </Field>
            )}
            {!guiaPick && sysPlans.length > 0 && (
              <Field label="Plano" hint={system === "guia" ? "Presença: ficha e link do Instagram. Recomendado: selo e primeiro na categoria. Capa: também o banner na capa (cadastre o banner em Publicidade da Guía, na Central)." : undefined}>
                <Select name="plan_id" value={planId} onChange={(e) => pickPlan(e.target.value)} data-testid="access-plan">
                  {sysPlans.map((p) => <option key={p.id} value={p.id}>{p.n}{p.price ? ` · ${fmtGs(p.price)}` : ""}</option>)}
                </Select>
              </Field>
            )}
            {aliado ? (
              <><input type="hidden" name="amount" value="0" /><input type="hidden" name="first_due" value={today} /></>
            ) : (
              <>
                <Field label="Valor por mês (Gs.)" hint={sysPlans.length || guiaPick ? "Já vem o preço do plano. Pode mudar." : undefined}><Input name="amount" inputMode="numeric" pattern="[0-9]*" placeholder="150000" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} data-testid="access-amount" /></Field>
                <BillingStart today={today} amount={Number(amount) || 0} defaultDue={defaultDue} />
              </>
            )}
            {(system === "pulpito" || system === "igreja") && (
              <Field label="E-mail da conta no Meu Púlpito" className="sm:col-span-2" hint="O mesmo e-mail com que o cliente entra no app. É por ele que o bloqueio e a liberação do Painel chegam ao Meu Púlpito.">
                <Input name="acct" type="email" required maxLength={160} autoComplete="off" placeholder="pastor@exemplo.com" data-testid="access-acct" />
              </Field>
            )}
            {system === "vitrix" && ramos.length > 0 && (
              <Field label="Ramo do catálogo" hint="O catálogo já nasce com categorias e produtos de exemplo desse ramo.">
                <Select name="ramo" value={ramo} onChange={(e) => setRamo(e.target.value)} data-testid="access-ramo">
                  {ramos.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </Select>
              </Field>
            )}
            {system === "vitrix" && direct && (
              <>
                {ramo === "otro" && (
                  <>
                    <Field label="Qual é o ramo" hint="Aparece como frase do catálogo."><Input name="v_segc" maxLength={60} placeholder="Ex.: Venda de piscinas" data-testid="vitrix-segc" /></Field>
                    <Field label="Categorias do catálogo" optional="opcional" hint="Separadas por vírgula. Com categorias, o catálogo nasce sem produtos de exemplo."><Input name="v_cats" maxLength={600} placeholder="Piscinas, Produtos químicos, Acessórios" data-testid="vitrix-cats" /></Field>
                  </>
                )}
                <Field label="Endereço do catálogo" optional="opcional" hint="Vazio = o nome sem espaços. Ex.: pizzariabella.araujotechsistemas.com">
                  <div className="flex items-center gap-1.5"><Input name="v_sub" maxLength={40} autoCapitalize="none" placeholder="pizzariabella" className="min-w-0" data-testid="vitrix-sub" /><span className="shrink-0 text-xs text-graphite-500">.araujotechsistemas.com</span></div>
                </Field>
                <Field label="Instagram" optional="opcional"><Input name="v_ig" maxLength={120} autoCapitalize="none" placeholder="@pizzariabella" data-testid="vitrix-ig" /></Field>
                <Field label="Domínio próprio" optional="opcional"><Input name="v_domain" maxLength={120} autoCapitalize="none" placeholder="minegocio.com" /></Field>
                <div className="space-y-1.5">
                  <span className="block text-sm font-medium">Logo <span className="text-xs font-normal text-graphite-500">opcional</span></span>
                  <div className="flex items-center gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {vLogo && <img src={vLogo} alt="logo" className="h-14 w-14 rounded-lg border border-mist-200 bg-white object-contain" />}
                    <label className="inline-flex h-10 cursor-pointer items-center rounded-lg border border-mist-200 px-3 text-sm font-medium">
                      {vLogo ? "Trocar logo" : "Subir logo"}
                      <input type="file" accept="image/*" className="sr-only" data-testid="vitrix-logo-file" onChange={async (e) => {
                        const f = e.target.files?.[0]; e.target.value = "";
                        if (f) setVLogo(await resizeImage(f, 512, { png: /png|webp|svg/.test(f.type), q: 0.92 }));
                      }} />
                    </label>
                    {vLogo && <button type="button" className="text-sm underline" onClick={() => setVLogo("")}>Tirar</button>}
                  </div>
                </div>
              </>
            )}
            {system === "guia" && direct && <GuiaFields cats={guiaCats} imgs={imgs} setImgs={setImgs} />}
            {system === "guia" && !direct && guiaCats.length > 0 && (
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
            {upload.busy && <p className="text-sm text-graphite-600 sm:col-span-2">{upload.busy}</p>}
            {upload.error && <div className="sm:col-span-2"><Alert>{upload.error}</Alert></div>}
            <div className="flex items-end sm:col-span-2">
              <SubmitButton disabled={working} data-testid="access-submit">{system === "guia" && direct ? "Publicar na Guía e criar acesso" : "Criar acesso"}</SubmitButton>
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
            <div className="space-y-1.5" data-testid="torq-specialties">
              <span className="block text-sm font-medium">Atende</span>
              <div className="flex flex-wrap gap-3 pt-1.5 text-sm">
                {([["carros", "Carros"], ["motos", "Motos"], ["caminhoes", "Caminhões"], ["maquinas", "Máquinas"]] as const).map(([v, l]) => (
                  <label key={v} className="flex items-center gap-1.5"><input type="checkbox" name="specialty" value={v} defaultChecked={v === "carros"} /> {l}</label>
                ))}
              </div>
            </div>
            <Field label="RUC da oficina" optional="opcional"><Input name="legal_id" maxLength={30} placeholder="80012345-6" /></Field>
            <Field label="Endereço da oficina" optional="opcional"><Input name="address" maxLength={200} placeholder="Av. Santa Rita 123" /></Field>
            <Field label="Valor por mês (Gs.)"><Input name="amount" inputMode="numeric" pattern="[0-9]*" placeholder="250000" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} data-testid="access-amount" /></Field>
            <BillingStart today={today} amount={Number(amount) || 0} defaultDue={defaultDue} />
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
          <p className="text-xs font-medium text-graphite-600">{state.link ? (state.link.includes("guiadesantarita.com/l/") ? "Link para a bio do Instagram do cliente:" : state.login && state.link.includes("araujotechsistemas") ? "Mande o acesso para o cliente:" : "Mande para o cliente criar a senha:") : "Avise o cliente:"}</p>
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
