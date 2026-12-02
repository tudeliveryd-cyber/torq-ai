import type { Metadata } from "next";
import Image from "next/image";
import { CalendarDays, CheckCircle2, Clock, Download, Layers, MessageSquareWarning, ShieldCheck, XCircle } from "lucide-react";
import araujoLogo from "@/public/brand/araujo-tech-logo-branco.png";
import { ClientDecisionForm } from "@/components/sales/client-decision-form";
import { BackToAraujo } from "@/components/sales/back-to-araujo";
import { fmtMoney, proposalCode } from "@/lib/proposal";
import { recordView, versionByToken } from "@/lib/proposal-server";

/* Página pública da proposta (em espanhol): o cliente vê a versão enviada (congelada), baixa o PDF e responde.
   Nunca mostra custos internos, margem ou horas. */

export const metadata: Metadata = { title: "Propuesta · Araújo Tech Sistemas", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const fmtDate = (iso?: string | null) => (iso ? new Intl.DateTimeFormat("es-PY", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Asuncion" }).format(new Date(iso)) : "—");
const lines = (t?: string | null) => (t ?? "").split("\n").map((x) => x.replace(/^\s*[•\-*]\s*/, "").trim()).filter(Boolean);

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-mist">
      <header className="bg-[#0B0414] [print-color-adjust:exact]">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4">
          <a href="https://araujotechsistemas.com" aria-label="Araújo Tech Sistemas" data-testid="proposal-logo"><Image src={araujoLogo} alt="Araújo Tech Sistemas" priority sizes="160px" className="h-9 w-auto" /></a>
          <div className="print:hidden"><BackToAraujo /></div>
        </div>
        <div className="h-[3px] bg-[#FFC21A]" />
      </header>
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">{children}</main>
      <footer className="mx-auto max-w-3xl px-4 pb-10 text-center text-xs text-graphite-500">Araújo Tech Sistemas · <a href="https://araujotechsistemas.com" className="underline">araujotechsistemas.com</a></footer>
    </div>
  );
}

function Block({ title, icon, children, testId }: { title: string; icon?: React.ReactNode; children: React.ReactNode; testId?: string }) {
  return (
    <section className="rounded-2xl border border-mist-200 bg-white p-5 sm:p-6 [break-inside:avoid]" data-testid={testId}>
      <h2 className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[0.08em] text-brand">{icon}{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}
function Para({ text }: { text?: string | null }) {
  return (
    <div className="space-y-1.5 text-[15px] leading-relaxed">
      {(text ?? "").split("\n").filter((l) => l.trim()).map((l, i) => /^\s*[•\-*]\s/.test(l)
        ? <p key={i} className="flex gap-2"><span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" /><span>{l.replace(/^\s*[•\-*]\s*/, "")}</span></p>
        : <p key={i}>{l}</p>)}
    </div>
  );
}

export default async function Proposal({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const v = await versionByToken(token);
  if (!v || v.deleted || (v.expired && !v.decision)) {
    return (
      <Shell>
        <section className="rounded-2xl border border-mist-200 bg-white p-6 text-center" data-testid="proposal-invalid">
          <h1 className="h-display text-xl">{v?.expired ? "Esta propuesta venció" : "Enlace no válido"}</h1>
          <p className="mt-2 text-graphite-600">{v?.expired ? "El plazo de validez terminó. Pida una propuesta actualizada a Araújo Tech Sistemas." : "Este enlace venció o fue reemplazado. Pida uno nuevo a Araújo Tech Sistemas."}</p>
        </section>
      </Shell>
    );
  }
  await recordView(v);
  const p = v.snapshot;
  const cur = p.currency ?? "PYG";
  const m = (n: number) => fmtMoney(n, cur);
  const code = proposalCode(p.no, p.created_at);
  const replaced = v.version !== v.latest;
  const monthly = (p.extras ?? []).filter((e) => e.monthly);
  const once = (p.extras ?? []).filter((e) => !e.monthly);
  const { adminClient } = await import("@/lib/supabase/admin");
  const admin = adminClient();
  const { data: signed } = admin && p.photos?.length ? await admin.storage.from("sales-custom").createSignedUrls(p.photos, 3600) : { data: [] };
  const urls = (signed ?? []).map((s) => s.signedUrl).filter(Boolean) as string[];

  return (
    <Shell>
      {replaced && <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" data-testid="proposal-replaced">Hay una versión más nueva de esta propuesta. Esta versión queda solo para consulta; pida el enlace actualizado.</p>}
      <section className="overflow-hidden rounded-2xl border border-mist-200 bg-white" data-testid="proposal">
        <div className="bg-gradient-to-br from-[#0B0414] to-[#2A0B47] px-5 py-6 text-white sm:px-7 [print-color-adjust:exact]">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <p className="text-[12px] font-semibold uppercase tracking-[0.1em] text-[#FFC21A]">Propuesta comercial</p>
            <p className="text-right text-[12px] text-white/70">N.º <b className="text-white">{code}</b> · Versión {p.version}<br />{fmtDate(p.created_at)}</p>
          </div>
          <h1 className="h-display mt-3 text-[26px] leading-tight sm:text-[30px]" data-testid="proposal-title">{p.project_name || `Sistema para ${p.business_name}`}</h1>
          <p className="mt-1 text-white/80">{p.business_name}{p.contact_name ? ` · Atención: ${p.contact_name}` : ""}</p>
        </div>
        <dl className="grid grid-cols-2 divide-x divide-mist-200 border-b border-mist-200 sm:grid-cols-3">
          <div className="p-4"><dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-graphite-500">Inversión</dt><dd className="h-display mt-1 text-[20px] text-brand" data-testid="proposal-amount">{m(p.total)}</dd></div>
          <div className="p-4"><dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-graphite-500">Plazo</dt><dd className="h-display mt-1 text-[20px]">{p.days ? `${p.days} días` : "A combinar"}</dd></div>
          <div className="col-span-2 border-t border-mist-200 p-4 sm:col-span-1 sm:border-t-0"><dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-graphite-500">Válida hasta</dt><dd className="h-display mt-1 text-[20px]">{fmtDate(p.valid_until)}</dd></div>
        </dl>
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 sm:px-7">
          <p className="text-xs text-graphite-500">Puede descargar esta propuesta en PDF.</p>
          <div className="flex gap-2 print:hidden">
            <a href={`/propuesta/${token}/pdf`} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#0B0414] px-3 text-sm font-semibold text-white" data-testid="proposal-pdf"><Download className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Descargar PDF</a>
          </div>
        </div>
      </section>

      {(p.intro || p.description) && <Block title="Presentación" testId="proposal-intro"><Para text={p.intro || p.description} /></Block>}
      {p.tech_spec && <Block title="Descripción del sistema" testId="proposal-spec"><Para text={p.tech_spec} />{p.technologies && <p className="mt-3 text-sm text-graphite-600"><b className="text-graphite">Tecnologías:</b> {p.technologies}</p>}</Block>}
      {p.modules && p.modules.length > 0 && (
        <Block title="Módulos y funcionalidades" icon={<Layers className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />} testId="proposal-modules">
          <div className="grid gap-2.5 sm:grid-cols-2">
            {p.modules.map((mo, i) => (
              <div key={i} className="rounded-xl bg-mist/70 p-3.5">
                <p className="font-semibold"><span className="mr-1.5 inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#0B0414] text-[11px] text-[#FFC21A]">{i + 1}</span>{mo.name}</p>
                {mo.description && <p className="mt-1 text-sm text-graphite-600">{mo.description}</p>}
                {mo.features && mo.features.length > 0 && <ul className="mt-2 space-y-1 text-sm">{mo.features.map((f, j) => <li key={j} className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand" strokeWidth={1.75} aria-hidden="true" />{f}</li>)}</ul>}
              </div>
            ))}
          </div>
        </Block>
      )}
      {urls.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {urls.map((u) => (
            <a key={u} href={u} target="_blank" rel="noopener noreferrer" className="block h-20 w-20 overflow-hidden rounded-lg border border-mist-200">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={u} alt="Referencia" className="h-full w-full object-cover" />
            </a>
          ))}
        </div>
      )}

      <Block title="Inversión" testId="proposal-items">
        <ul className="divide-y divide-mist-200 overflow-hidden rounded-xl border border-mist-200">
          {p.items.map((i, k) => (
            <li key={k} className="flex items-start gap-3 px-4 py-3.5 [break-inside:avoid]">
              <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0B0414] text-[11px] font-semibold text-[#FFC21A] [print-color-adjust:exact]">{k + 1}</span>
              <div className="min-w-0 flex-1"><p className="text-[15px] font-semibold">{i.title}</p>{i.description && <p className="mt-0.5 whitespace-pre-line text-[14px] leading-snug text-graphite-600">{i.description}</p>}</div>
              <p className="shrink-0 text-[15px] font-semibold tabular-nums">{i.amount ? m(Number(i.amount)) : "Incluido"}</p>
            </li>
          ))}
          {once.map((e, k) => (
            <li key={`x${k}`} className="flex items-start gap-3 px-4 py-3.5">
              <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand text-[12px] font-semibold text-white">+</span>
              <div className="min-w-0 flex-1"><p className="text-[15px] font-semibold">{e.title}</p>{e.description && <p className="mt-0.5 text-[14px] text-graphite-600">{e.description}</p>}</div>
              <p className="shrink-0 text-[15px] font-semibold tabular-nums">{m(e.amount)}</p>
            </li>
          ))}
          {p.discount && p.discount.amount > 0 && (
            <>
              <li className="flex justify-between px-4 py-2.5 text-sm text-graphite-600"><span>Subtotal</span><span className="tabular-nums">{m(p.subtotal)}</span></li>
              <li className="flex justify-between px-4 py-2.5 text-sm font-semibold text-emerald-700" data-testid="proposal-discount"><span>Descuento{p.discount.type === "pct" ? ` (${p.discount.value}%)` : ""}</span><span className="tabular-nums">− {m(p.discount.amount)}</span></li>
            </>
          )}
        </ul>
        <div className="mt-3 flex items-end justify-between gap-3 rounded-xl bg-[#0B0414] px-4 py-4 text-white [print-color-adjust:exact]">
          <div><p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#FFC21A]">Inversión total</p><p className="text-[12px] text-white/60">{p.items.length + once.length} {p.items.length + once.length === 1 ? "ítem" : "ítems"}</p></div>
          <p className="h-display text-[28px] leading-none tabular-nums" data-testid="proposal-total">{m(p.total)}</p>
        </div>
        {monthly.length > 0 && (
          <div className="mt-3 rounded-xl border border-mist-200 p-3.5" data-testid="proposal-monthly">
            <p className="text-sm font-semibold">Servicios mensuales (opcionales)</p>
            {monthly.map((e, k) => <p key={k} className="mt-1 flex justify-between text-sm"><span>{e.title}</span><b className="tabular-nums">{m(e.amount)} / mes</b></p>)}
          </div>
        )}
      </Block>

      <div className="grid gap-4 sm:grid-cols-2">
        <Block title="Plazo" icon={<CalendarDays className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />}><p className="text-[15px]">{p.days ? `${p.days} días de desarrollo desde la aprobación.` : "A combinar."}</p></Block>
        <Block title="Validez" icon={<Clock className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />}><p className="text-[15px]">Hasta el {fmtDate(p.valid_until)}.</p></Block>
      </div>
      {p.payment_terms && <Block title="Condiciones de pago" testId="proposal-payment"><Para text={p.payment_terms} /></Block>}
      {(p.includes || p.excludes) && (
        <div className="grid gap-4 sm:grid-cols-2">
          {p.includes && <Block title="Incluye" testId="proposal-includes"><ul className="space-y-1.5 text-[15px]">{lines(p.includes).map((x, i) => <li key={i} className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" strokeWidth={1.75} aria-hidden="true" />{x}</li>)}</ul></Block>}
          {p.excludes && <Block title="No incluye" testId="proposal-excludes"><ul className="space-y-1.5 text-[15px]">{lines(p.excludes).map((x, i) => <li key={i} className="flex gap-2"><XCircle className="mt-0.5 h-4 w-4 shrink-0 text-graphite-500" strokeWidth={1.75} aria-hidden="true" />{x}</li>)}</ul></Block>}
        </div>
      )}
      {p.notes && <Block title="Observaciones"><Para text={p.notes} /></Block>}

      {v.decision ? (
        <section className={`rounded-2xl border p-5 text-center ${v.decision === "approved" ? "border-emerald-200 bg-emerald-50" : v.decision === "changes" ? "border-amber-200 bg-amber-50" : "border-red-200 bg-red-50"}`} data-testid="proposal-done">
          {v.decision === "approved" ? <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-700" aria-hidden="true" /> : v.decision === "changes" ? <MessageSquareWarning className="mx-auto h-8 w-8 text-amber-700" aria-hidden="true" /> : <XCircle className="mx-auto h-8 w-8 text-red-700" aria-hidden="true" />}
          <p className="mt-2 font-semibold">{v.decision === "approved" ? "Propuesta aprobada" : v.decision === "changes" ? "Cambios solicitados" : "Propuesta rechazada"}{v.decided_at ? ` el ${fmtDate(v.decided_at)}` : ""}{v.decided_name ? ` por ${v.decided_name}` : ""}</p>
          <p className="mt-1 text-sm text-graphite-600">{v.decision === "approved" ? "¡Gracias! Nos vamos a comunicar para los próximos pasos." : v.decision === "changes" ? "Recibimos sus comentarios. Le enviaremos una versión ajustada." : "Gracias por responder. Si quiere ajustar algo, escríbanos."}</p>
        </section>
      ) : replaced ? null : (
        <section className="rounded-2xl border border-mist-200 bg-white p-5 sm:p-6 print:hidden">
          <h2 className="font-semibold">¿Qué le pareció la propuesta?</h2>
          <div className="mt-4"><ClientDecisionForm token={token} total={m(p.total)} version={p.version} /></div>
          <p className="mt-4 flex items-start gap-2 text-xs text-graphite-500"><ShieldCheck className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" /> Su respuesta queda registrada con fecha, hora y la versión de la propuesta. Es una aprobación comercial, no una firma electrónica certificada.</p>
        </section>
      )}
    </Shell>
  );
}
