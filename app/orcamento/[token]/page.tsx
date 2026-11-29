import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CheckCircle2, Phone, XCircle } from "lucide-react";
import { respondQuote } from "@/app/actions/quote";
import { SubmitButton } from "@/components/ui/submit-button";
import { createClient } from "@/lib/supabase/server";
import { shopDate, shopMoney, workshopTz } from "@/lib/workshop";
import { waLink } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

type Quote = {
  number: number; order_status: string; status: "pending" | "approved" | "rejected"; responded_at: string | null; response_name: string | null; response_total: number | null;
  total: number; complaint: string | null; diagnosis: string | null; opened_at: string; client: string;
  vehicle: { make: string; model: string; year: number | null; plate: string | null };
  workshop: { name: string; phone: string | null; city: string | null; country: string; currency: string; logo: string | null };
  items: { kind: "labor" | "part"; description: string; quantity: number; unit_price: number }[];
};

const T = {
  pt: {
    title: "Orçamento", order: "OS nº {n}", hello: "Olá, {name}! Este é o orçamento do seu veículo.", vehicle: "Veículo", complaint: "Reclamação", diagnosis: "Diagnóstico",
    items: "Serviços e peças", labor: "Mão de obra", part: "Peça", total: "Total", yourName: "Seu nome", namePh: "Nome de quem aprova",
    approve: "Aprovar orçamento", reject: "Não aprovar", hint: "Ao aprovar, a oficina recebe sua resposta com nome, data e hora.",
    approved: "Orçamento aprovado por {name} em {date}.", rejected: "Orçamento não aprovado ({name}, {date}).", thanks: "Obrigado! A oficina já recebeu sua resposta.",
    closed: "Esta ordem de serviço já foi encerrada.", invalid: "Digite seu nome para responder.", error: "Não foi possível registrar a resposta. Tente novamente.",
    changed: "A oficina alterou o orçamento depois da sua resposta. Fale com ela para confirmar o valor.", talk: "Falar com a oficina", footer: "Orçamento gerado pelo TORQ AI.",
  },
  es: {
    title: "Presupuesto", order: "OS n.º {n}", hello: "¡Hola, {name}! Este es el presupuesto de su vehículo.", vehicle: "Vehículo", complaint: "Reclamo", diagnosis: "Diagnóstico",
    items: "Servicios y repuestos", labor: "Mano de obra", part: "Repuesto", total: "Total", yourName: "Su nombre", namePh: "Nombre de quien aprueba",
    approve: "Aprobar presupuesto", reject: "No aprobar", hint: "Al aprobar, el taller recibe su respuesta con nombre, fecha y hora.",
    approved: "Presupuesto aprobado por {name} el {date}.", rejected: "Presupuesto no aprobado ({name}, {date}).", thanks: "¡Gracias! El taller ya recibió su respuesta.",
    closed: "Esta orden de servicio ya fue cerrada.", invalid: "Escriba su nombre para responder.", error: "No se pudo registrar la respuesta. Intente de nuevo.",
    changed: "El taller modificó el presupuesto después de su respuesta. Comuníquese con el taller para confirmar el valor.", talk: "Hablar con el taller", footer: "Presupuesto generado con TORQ AI.",
  },
};
const f = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));

export default async function PublicQuote({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ r?: string }> }) {
  const [{ token }, { r }] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/i.test(token)) notFound();
  const supabase = await createClient();
  const { data } = await supabase.rpc("public_quote", { p_token: token });
  const q = data as Quote | null;
  if (!q) notFound();
  const locale = q.workshop.country === "BR" ? "pt" : "es";
  const t = T[locale];
  const tz = workshopTz(q.workshop.country);
  const money = (n: number) => shopMoney(Number(n), q.workshop.currency, locale);
  const closed = q.order_status === "delivered" || q.order_status === "canceled";
  const changed = q.status !== "pending" && q.response_total != null && Number(q.response_total) !== Number(q.total);
  const v = q.vehicle;
  const logo = q.workshop.logo && /^data:image\/(png|jpeg);base64,/.test(q.workshop.logo) ? q.workshop.logo : null;
  const talk = q.workshop.phone ? waLink(`${t.title} ${f(t.order, { n: q.number })}`, q.workshop.phone, q.workshop.country) : null;

  return (
    <main lang={locale === "pt" ? "pt-BR" : "es"} className="min-h-dvh bg-mist px-4 py-6 sm:py-10">
      <div className="mx-auto max-w-xl space-y-4">
        <header className="flex items-center gap-3 rounded-xl border border-mist-200 bg-white p-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- logo da oficina em data URL */}
          {logo && <img src={logo} alt="" className="h-12 w-12 rounded-lg object-contain" />}
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{q.workshop.name}</p>
            {q.workshop.city && <p className="text-xs text-graphite-500">{q.workshop.city}</p>}
          </div>
          <div className="text-right">
            <p className="eyebrow text-[11px] text-graphite-500">{t.title}</p>
            <p className="font-mono text-sm">{f(t.order, { n: q.number })}</p>
          </div>
        </header>

        <section className="space-y-3 rounded-xl border border-mist-200 bg-white p-5">
          <p className="text-sm">{f(t.hello, { name: q.client })}</p>
          <div className="text-sm">
            <p className="eyebrow text-[11px] text-graphite-500">{t.vehicle}</p>
            <p className="font-medium">{[v.make, v.model, v.year ?? ""].join(" ").trim()}{v.plate ? ` · ${v.plate}` : ""}</p>
          </div>
          {q.complaint && (<div className="text-sm"><p className="eyebrow text-[11px] text-graphite-500">{t.complaint}</p><p className="whitespace-pre-line">{q.complaint}</p></div>)}
          {q.diagnosis && (<div className="text-sm"><p className="eyebrow text-[11px] text-graphite-500">{t.diagnosis}</p><p className="whitespace-pre-line">{q.diagnosis}</p></div>)}
        </section>

        <section className="overflow-hidden rounded-xl border border-mist-200 bg-white">
          <h2 className="border-b border-mist-200 px-5 py-3 text-sm font-semibold">{t.items}</h2>
          <ul className="divide-y divide-mist-200" data-testid="public-items">
            {q.items.map((i, k) => (
              <li key={k} className="flex items-start gap-3 px-5 py-3 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{i.description}</span>
                  <span className="block text-graphite-500">{i.kind === "labor" ? t.labor : t.part} · {Number(i.quantity).toLocaleString(locale === "pt" ? "pt-BR" : "es-PY", { maximumFractionDigits: 2 })} × {money(i.unit_price)}</span>
                </span>
                <span className="font-mono">{money(Number(i.quantity) * Number(i.unit_price))}</span>
              </li>
            ))}
          </ul>
          <div className="flex items-center justify-between border-t border-mist-200 bg-mist px-5 py-3">
            <span className="font-medium">{t.total}</span>
            <span className="font-mono text-lg font-semibold" data-testid="public-total">{money(q.total)}</span>
          </div>
        </section>

        <section className="rounded-xl border border-mist-200 bg-white p-5" data-testid="public-answer" data-status={q.status}>
          {r === "ok" && <p className="mb-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{t.thanks}</p>}
          {r === "invalid" && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{t.invalid}</p>}
          {r === "error" && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{t.error}</p>}
          {q.status === "approved" && (
            <p className="flex items-start gap-2 font-medium text-emerald-700"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />{f(t.approved, { name: q.response_name ?? "", date: shopDate(q.responded_at!, locale, tz) })}</p>
          )}
          {q.status === "rejected" && (
            <p className="flex items-start gap-2 font-medium text-red-700"><XCircle className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />{f(t.rejected, { name: q.response_name ?? "", date: shopDate(q.responded_at!, locale, tz) })}</p>
          )}
          {changed && <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{t.changed}</p>}
          {q.status === "pending" && closed && <p className="text-sm text-graphite-600">{t.closed}</p>}
          {q.status === "pending" && !closed && (
            <form action={respondQuote.bind(null, token)} className="space-y-3">
              <label className="block text-sm font-medium" htmlFor="qname">{t.yourName}</label>
              <input id="qname" name="name" required minLength={2} maxLength={80} placeholder={t.namePh} autoComplete="name"
                className="h-11 w-full rounded-lg border border-mist-200 bg-white px-3 text-base outline-none focus:border-brand" />
              <div className="flex flex-col gap-2 sm:flex-row">
                <SubmitButton name="decision" value="approved" className="h-12 flex-1" data-testid="public-approve">
                  <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />{t.approve}
                </SubmitButton>
                <SubmitButton name="decision" value="rejected" variant="secondary" className="h-12 flex-1" data-testid="public-reject">
                  <XCircle className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />{t.reject}
                </SubmitButton>
              </div>
              <p className="text-xs text-graphite-500">{t.hint}</p>
            </form>
          )}
          {talk && (
            <a href={talk} className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-brand" rel="noopener">
              <Phone className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />{t.talk}
            </a>
          )}
        </section>
        <p className="text-center text-xs text-graphite-500">{t.footer}</p>
      </div>
    </main>
  );
}
