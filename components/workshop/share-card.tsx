import { CheckCircle2, Clock, MessageCircle, XCircle } from "lucide-react";
import { CopyText } from "@/components/admin/copy-text";
import { SubmitButton } from "@/components/ui/submit-button";
import { readyWhatsapp, sendQuoteWhatsapp } from "@/app/actions/workshop";
import { fmt } from "@/lib/i18n/format";
import type { getDictionary } from "@/lib/i18n/server";

type W = Awaited<ReturnType<typeof getDictionary>>["t"]["app"]["workshop"];

/** Orçamento para o cliente pelo WhatsApp: envio com link de aprovação, resposta do cliente e aviso de "pronto". */
export function ShareCard({
  w,
  order,
  hasItems,
  hasPhone,
  link,
  date,
  money,
  error,
}: {
  w: W;
  order: { id: string; status: string; total: number; quote_status: string | null; quote_shared_at: string | null; quote_responded_at: string | null; quote_response_name: string | null; quote_response_total: number | null };
  hasItems: boolean;
  hasPhone: boolean;
  link: string | null;
  date: (iso: string) => string;
  money: (n: number) => string;
  error?: string | null;
}) {
  const s = w.share;
  const st = order.quote_status;
  const answered = st === "approved" || st === "rejected";
  const changed = answered && order.quote_response_total != null && Number(order.quote_response_total) !== Number(order.total);
  const closed = order.status === "delivered" || order.status === "canceled";
  return (
    <section className="rounded-xl border border-mist-200 bg-white p-5 sm:p-6" data-testid="share-card">
      <h2 className="flex items-center gap-2 font-semibold">
        <MessageCircle className="h-5 w-5 text-brand" strokeWidth={1.75} aria-hidden="true" />
        {s.title}
      </h2>
      <div className="mt-3 text-sm" data-testid="quote-status" data-status={st ?? "none"}>
        {!st && <p className="text-graphite-600">{s.none}</p>}
        {st === "pending" && (
          <p className="flex items-start gap-2 text-graphite-700"><Clock className="mt-0.5 h-4 w-4 shrink-0 text-graphite-500" strokeWidth={1.75} aria-hidden="true" />{fmt(s.pending, { date: date(order.quote_shared_at!) })}</p>
        )}
        {st === "approved" && (
          <p className="flex items-start gap-2 font-medium text-emerald-700"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />{fmt(s.approved, { name: order.quote_response_name ?? "", date: date(order.quote_responded_at!), total: money(Number(order.quote_response_total)) })}</p>
        )}
        {st === "rejected" && (
          <p className="flex items-start gap-2 font-medium text-red-700"><XCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />{fmt(s.rejected, { name: order.quote_response_name ?? "", date: date(order.quote_responded_at!), total: money(Number(order.quote_response_total)) })}</p>
        )}
        {changed && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-amber-800" data-testid="quote-changed">{s.changed}</p>}
        {error && <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-red-700" role="alert">{w.errors[error as keyof typeof w.errors] ?? w.errors.generic}</p>}
      </div>
      {!hasPhone && <p className="mt-2 text-xs text-graphite-500">{s.noPhone}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        {order.status !== "canceled" && (hasItems ? (
          <form action={sendQuoteWhatsapp.bind(null, order.id)}>
            <SubmitButton size="sm" variant={st ? "secondary" : "primary"} data-testid="quote-whatsapp">
              <MessageCircle className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              {st ? s.resend : s.send}
            </SubmitButton>
          </form>
        ) : (
          <p className="text-sm text-graphite-500">{s.noItems}</p>
        ))}
        {link && !closed && <CopyText text={link} label={s.copy} copiedLabel={s.copied} testId="quote-copy" />}
        {order.status === "ready" && (
          <form action={readyWhatsapp.bind(null, order.id)}>
            <SubmitButton size="sm" variant="secondary" data-testid="ready-whatsapp">
              <MessageCircle className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              {s.ready}
            </SubmitButton>
          </form>
        )}
      </div>
    </section>
  );
}
