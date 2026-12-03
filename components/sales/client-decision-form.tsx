"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, MessageSquareWarning, XCircle } from "lucide-react";
import { Alert, Field, Input } from "@/components/ui/field";
import { keepForm } from "@/lib/use-keep-form";
import { clientDecideQuote, type CustomState } from "@/app/actions/sales-custom";

/** El cliente aprueba (confirmando sus datos), pide cambios o rechaza la propuesta. */
export function ClientDecisionForm({ token, total, version, lang = "es" }: { token: string; total: string; version: number; lang?: "es" | "pt" }) {
  const router = useRouter();
  const t = (es: string, pt: string) => (lang === "pt" ? pt : es);
  const [mode, setMode] = useState<"" | "approved" | "changes" | "rejected">("");
  const [state, action, busy] = useActionState<CustomState, FormData>(async (p, fd) => {
    const r = await clientDecideQuote(p, fd);
    if (r.ok) router.refresh();
    return r;
  }, {});
  if (!mode) {
    return (
      <div className="grid gap-2 sm:grid-cols-3" data-testid="proposal-actions">
        <button type="button" onClick={() => setMode("approved")} className="flex h-12 items-center justify-center gap-2 rounded-xl bg-[#1F8F4E] font-semibold text-white" data-testid="proposal-approve-open"><CheckCircle2 className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" /> {t("Aprobar", "Aprovar")}</button>
        <button type="button" onClick={() => setMode("changes")} className="flex h-12 items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 font-semibold text-amber-900" data-testid="proposal-changes-open"><MessageSquareWarning className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" /> {t("Pedir cambios", "Pedir alterações")}</button>
        <button type="button" onClick={() => setMode("rejected")} className="flex h-12 items-center justify-center gap-2 rounded-xl border border-mist-200 font-semibold text-graphite-600" data-testid="proposal-reject"><XCircle className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" /> {t("Rechazar", "Recusar")}</button>
      </div>
    );
  }
  return (
    <form onSubmit={keepForm(action)} className="space-y-3" data-testid="proposal-form">
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="decision" value={mode} />
      <input type="hidden" name="lang" value={lang} />
      {mode === "approved" && <p className="rounded-lg bg-emerald-50 px-3 py-2.5 text-sm text-emerald-900">{t("Confirme los datos del responsable para aprobar la versión", "Confirme os dados do responsável para aprovar a versão")} {version} {t("por", "por")} <b>{total}</b>.</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("Nombre completo", "Nome completo")} optional={mode === "approved" ? undefined : "opcional"}><Input name="client_name" maxLength={120} autoComplete="name" required={mode === "approved"} data-testid="proposal-name" /></Field>
        {mode === "approved" && <Field label={t("Documento (CI o RUC)", "Documento (CPF, CNPJ, CI ou RUC)")}><Input name="client_doc" maxLength={40} required inputMode="numeric" data-testid="proposal-doc" /></Field>}
        {mode === "approved" && <Field label="Cargo" optional="opcional"><Input name="client_role" maxLength={80} placeholder={t("Ej.: Propietario", "Ex.: Proprietário")} data-testid="proposal-role" /></Field>}
        {mode === "approved" && <Field label={t("Correo", "E-mail")} optional="opcional"><Input name="client_email" type="email" maxLength={160} autoComplete="email" data-testid="proposal-email" /></Field>}
      </div>
      <Field label={mode === "changes" ? t("¿Qué le gustaría cambiar?", "O que gostaria de mudar?") : mode === "rejected" ? t("¿Nos cuenta el motivo?", "Pode nos contar o motivo?") : t("Comentario", "Comentário")} optional={mode === "changes" ? undefined : "opcional"}>
        <textarea name="client_comment" rows={3} maxLength={2000} required={mode === "changes"} className="block w-full rounded-lg border border-mist-200 bg-white px-3.5 py-3 text-[15px]" data-testid="proposal-comment" />
      </Field>
      {mode === "approved" && (
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="accept" required className="mt-1" data-testid="proposal-accept" /> {t("Leí la propuesta y acepto el alcance, la inversión, el plazo y las condiciones de pago.", "Li a proposta e aceito o escopo, o investimento, o prazo e as condições de pagamento.")}</label>
      )}
      {state.error && <Alert>{state.error}</Alert>}
      <div className="flex flex-wrap gap-2">
        <button disabled={busy} className={`inline-flex h-12 items-center rounded-xl px-5 font-semibold text-white disabled:opacity-50 ${mode === "approved" ? "bg-[#1F8F4E]" : mode === "changes" ? "bg-amber-600" : "bg-red-700"}`} data-testid={mode === "approved" ? "proposal-approve" : mode === "changes" ? "proposal-changes-confirm" : "proposal-reject-confirm"}>
          {mode === "approved" ? t("Confirmar aprobación", "Confirmar aprovação") : mode === "changes" ? t("Enviar pedido de cambios", "Enviar pedido de alterações") : t("Rechazar propuesta", "Recusar proposta")}
        </button>
        <button type="button" onClick={() => setMode("")} className="inline-flex h-12 items-center rounded-xl border border-mist-200 px-5 font-semibold">{t("Volver", "Voltar")}</button>
      </div>
    </form>
  );
}
