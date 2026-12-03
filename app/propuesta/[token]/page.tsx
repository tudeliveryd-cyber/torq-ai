import type { Metadata } from "next";
import Image from "next/image";
import { CalendarDays, CheckCircle2, Clock, Download, Layers, MessageSquareWarning, ShieldCheck, XCircle } from "lucide-react";
import araujoLogo from "@/public/brand/araujo-tech-logo-branco.png";
import { ClientDecisionForm } from "@/components/sales/client-decision-form";
import { BackToAraujo } from "@/components/sales/back-to-araujo";
import { cookies } from "next/headers";
import { RepLangSwitch } from "@/components/sales/lang-switch";
import { fmtMoney, localize, proposalCode, type PLang } from "@/lib/proposal";
import { recordView, versionByToken } from "@/lib/proposal-server";

/* Página pública da proposta (espanhol ou português, botão ES/PT): o cliente vê a versão enviada (congelada), baixa o PDF e responde.
   Nunca mostra custos internos, margem ou horas. */

export async function generateMetadata({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ lang?: string }> }): Promise<Metadata> {
  const { token } = await params;
  const pt = (await searchParams).lang === "pt";
  const title = pt ? "Orçamento · Araújo Tech Sistemas" : "Presupuesto · Araújo Tech Sistemas";
  const description = pt ? "Proposta comercial da Araújo Tech Sistemas. Veja, baixe o PDF e aprove online." : "Propuesta comercial de Araújo Tech Sistemas. Véala, descargue el PDF y apruébela en línea.";
  const safe = /^[A-Za-z0-9_-]{20,100}$/.test(token) ? token : "x";
  const images = [{ url: `/propuesta/${safe}/og?lang=${pt ? "pt" : "es"}`, width: 1200, height: 630, alt: title }];
  return {
    title: { absolute: title },
    description,
    applicationName: "Araújo Tech Sistemas",
    appleWebApp: { capable: true, title: "Araújo Tech", statusBarStyle: "black-translucent" },
    manifest: "/icons/araujo/propuesta.webmanifest",
    icons: { icon: "/icons/araujo/icon-192.png", apple: "/icons/araujo/apple-touch-icon.png" },
    openGraph: { title, description, siteName: "Araújo Tech Sistemas", locale: pt ? "pt_BR" : "es_PY", type: "website", images },
    twitter: { card: "summary_large_image", title, description, images },
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
}
export const dynamic = "force-dynamic";

const fmtDate = (iso?: string | null, lang: PLang = "es") => (iso ? new Intl.DateTimeFormat(lang === "pt" ? "pt-BR" : "es-PY", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Asuncion" }).format(new Date(iso)) : "—");
const lines = (t?: string | null) => (t ?? "").split("\n").map((x) => x.replace(/^\s*[•\-*]\s*/, "").trim()).filter(Boolean);

function Shell({ children, lang }: { children: React.ReactNode; lang: PLang }) {
  return (
    <div className="min-h-dvh bg-mist">
      <header className="bg-[#0B0414] [print-color-adjust:exact]">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4">
          <a href="https://araujotechsistemas.com" aria-label="Araújo Tech Sistemas" data-testid="proposal-logo"><Image src={araujoLogo} alt="Araújo Tech Sistemas" priority sizes="160px" className="h-9 w-auto" /></a>
          <div className="flex items-center gap-2 print:hidden"><RepLangSwitch lang={lang} cookie="p_lang" testId="proposal-lang" /><BackToAraujo label={lang === "pt" ? "Voltar" : "Volver"} /></div>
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

export default async function Proposal({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ lang?: string }> }) {
  const { token } = await params;
  const q = (await searchParams).lang;
  const lang: PLang = q === "pt" || q === "es" ? q : (await cookies()).get("p_lang")?.value === "pt" ? "pt" : "es";
  const t = (es: string, pt: string) => (lang === "pt" ? pt : es);
  const d = (iso?: string | null) => fmtDate(iso, lang);
  const v = await versionByToken(token);
  if (!v || v.deleted || (v.expired && !v.decision)) {
    return (
      <Shell lang={lang}>
        <section className="rounded-2xl border border-mist-200 bg-white p-6 text-center" data-testid="proposal-invalid">
          <h1 className="h-display text-xl">{v?.expired ? t("Esta propuesta venció", "Esta proposta venceu") : t("Enlace no válido", "Link inválido")}</h1>
          <p className="mt-2 text-graphite-600">{v?.expired ? t("El plazo de validez terminó. Pida una propuesta actualizada a Araújo Tech Sistemas.", "O prazo de validade terminou. Peça uma proposta atualizada à Araújo Tech Sistemas.") : t("Este enlace venció o fue reemplazado. Pida uno nuevo a Araújo Tech Sistemas.", "Este link venceu ou foi substituído. Peça um novo à Araújo Tech Sistemas.")}</p>
        </section>
      </Shell>
    );
  }
  await recordView(v);
  const { adminClient } = await import("@/lib/supabase/admin");
  const admin = adminClient();
  const { versionI18n } = await import("@/lib/proposal-server");
  const i18n = lang === "pt" ? await versionI18n(admin, v.request_id, v.version, v.snapshot).catch(() => null) : null;
  const p = localize(i18n ? { ...v.snapshot, i18n } : v.snapshot, lang);
  const cur = p.currency ?? "PYG";
  const m = (n: number) => fmtMoney(n, cur);
  const code = proposalCode(p.no, p.created_at);
  const replaced = v.version !== v.latest;
  const monthly = (p.extras ?? []).filter((e) => e.monthly);
  const once = (p.extras ?? []).filter((e) => !e.monthly);
  const { data: signed } = admin && p.photos?.length ? await admin.storage.from("sales-custom").createSignedUrls(p.photos, 3600) : { data: [] };
  const { data: logoSigned } = admin && p.client_logo ? await admin.storage.from("sales-custom").createSignedUrl(p.client_logo, 3600) : { data: null };
  const logoUrl = logoSigned?.signedUrl ?? null;
  const urls = (signed ?? []).map((s) => s.signedUrl).filter(Boolean) as string[];

  return (
    <Shell lang={lang}>
      {replaced && <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" data-testid="proposal-replaced">{t("Hay una versión más nueva de esta propuesta. Esta versión queda solo para consulta; pida el enlace actualizado.", "Existe uma versão mais nova desta proposta. Esta versão fica só para consulta; peça o link atualizado.")}</p>}
      <section className="overflow-hidden rounded-2xl border border-mist-200 bg-white" data-testid="proposal">
        <div className="bg-gradient-to-br from-[#0B0414] to-[#2A0B47] px-5 py-6 text-white sm:px-7 [print-color-adjust:exact]">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <p className="text-[12px] font-semibold uppercase tracking-[0.1em] text-[#FFC21A]">{t("Propuesta comercial", "Proposta comercial")}</p>
            <p className="text-right text-[12px] text-white/70">N.º <b className="text-white">{code}</b> · {t("Versión", "Versão")} {p.version}<br />{d(p.created_at)}</p>
          </div>
          <div className="mt-3 flex items-center gap-4">
            <div className="min-w-0 flex-1">
              <h1 className="h-display text-[26px] leading-tight sm:text-[30px]" data-testid="proposal-title">{p.project_name || `Sistema para ${p.business_name}`}</h1>
              <p className="mt-1 text-white/80">{p.business_name}{p.contact_name ? ` · ${t("Atención", "A/C")}: ${p.contact_name}` : ""}</p>
            </div>
            {logoUrl && (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-white p-1.5 sm:h-20 sm:w-20" data-testid="proposal-client-logo">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={logoUrl} alt={p.business_name} className="max-h-full max-w-full object-contain" />
              </div>
            )}
          </div>
        </div>
        <dl className="grid grid-cols-2 divide-x divide-mist-200 border-b border-mist-200 sm:grid-cols-3">
          <div className="p-4"><dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-graphite-500">{t("Inversión", "Investimento")}</dt><dd className="h-display mt-1 text-[20px] text-brand" data-testid="proposal-amount">{m(p.total)}</dd></div>
          <div className="p-4"><dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-graphite-500">{t("Plazo", "Prazo")}</dt><dd className="h-display mt-1 text-[20px]">{p.days ? `${p.days} ${t("días", "dias")}` : t("A combinar", "A combinar")}</dd></div>
          <div className="col-span-2 border-t border-mist-200 p-4 sm:col-span-1 sm:border-t-0"><dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-graphite-500">{t("Válida hasta", "Válida até")}</dt><dd className="h-display mt-1 text-[20px]">{d(p.valid_until)}</dd></div>
        </dl>
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 sm:px-7">
          <p className="text-xs text-graphite-500">{t("Puede descargar esta propuesta en PDF.", "Você pode baixar esta proposta em PDF.")}</p>
          <div className="flex gap-2 print:hidden">
            <a href={`/propuesta/${token}/pdf?lang=${lang}`} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#0B0414] px-3 text-sm font-semibold text-white" data-testid="proposal-pdf"><Download className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> {t("Descargar PDF", "Baixar PDF")}</a>
          </div>
        </div>
      </section>

      {(p.intro || p.description) && <Block title={t("Presentación", "Apresentação")} testId="proposal-intro"><Para text={p.intro || p.description} /></Block>}
      {p.tech_spec && <Block title={t("Descripción del sistema", "Descrição do sistema")} testId="proposal-spec"><Para text={p.tech_spec} />{p.technologies && <p className="mt-3 text-sm text-graphite-600"><b className="text-graphite">{t("Tecnologías", "Tecnologias")}:</b> {p.technologies}</p>}</Block>}
      {p.modules && p.modules.length > 0 && (
        <Block title={t("Módulos y funcionalidades", "Módulos e funcionalidades")} icon={<Layers className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />} testId="proposal-modules">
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
              <img src={u} alt={t("Referencia", "Referência")} className="h-full w-full object-cover" />
            </a>
          ))}
        </div>
      )}

      <Block title={t("Inversión", "Investimento")} testId="proposal-items">
        <ul className="divide-y divide-mist-200 overflow-hidden rounded-xl border border-mist-200">
          {p.items.map((i, k) => (
            <li key={k} className="flex items-start gap-3 px-4 py-3.5 [break-inside:avoid]">
              <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0B0414] text-[11px] font-semibold text-[#FFC21A] [print-color-adjust:exact]">{k + 1}</span>
              <div className="min-w-0 flex-1"><p className="text-[15px] font-semibold">{i.title}</p>{i.description && <p className="mt-0.5 whitespace-pre-line text-[14px] leading-snug text-graphite-600">{i.description}</p>}</div>
              <p className="shrink-0 text-[15px] font-semibold tabular-nums">{i.amount ? m(Number(i.amount)) : t("Incluido", "Incluído")}</p>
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
              <li className="flex justify-between px-4 py-2.5 text-sm font-semibold text-emerald-700" data-testid="proposal-discount"><span>{t("Descuento", "Desconto")}{p.discount.type === "pct" ? ` (${p.discount.value}%)` : ""}</span><span className="tabular-nums">− {m(p.discount.amount)}</span></li>
            </>
          )}
        </ul>
        <div className="mt-3 flex items-end justify-between gap-3 rounded-xl bg-[#0B0414] px-4 py-4 text-white [print-color-adjust:exact]">
          <div><p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#FFC21A]">{t("Inversión total", "Investimento total")}</p><p className="text-[12px] text-white/60">{p.items.length + once.length} {p.items.length + once.length === 1 ? t("ítem", "item") : t("ítems", "itens")}</p></div>
          <p className="h-display text-[28px] leading-none tabular-nums" data-testid="proposal-total">{m(p.total)}</p>
        </div>
        {monthly.length > 0 && (
          <div className="mt-3 rounded-xl border border-mist-200 p-3.5" data-testid="proposal-monthly">
            <p className="text-sm font-semibold">{t("Servicios mensuales (opcionales)", "Serviços mensais (opcionais)")}</p>
            {monthly.map((e, k) => <p key={k} className="mt-1 flex justify-between text-sm"><span>{e.title}</span><b className="tabular-nums">{m(e.amount)} / {t("mes", "mês")}</b></p>)}
          </div>
        )}
      </Block>

      <div className="grid gap-4 sm:grid-cols-2">
        <Block title={t("Plazo", "Prazo")} icon={<CalendarDays className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />}><p className="text-[15px]">{p.days ? t(`${p.days} días de desarrollo desde la aprobación.`, `${p.days} dias de desenvolvimento a partir da aprovação.`) : t("A combinar.", "A combinar.")}</p></Block>
        <Block title={t("Validez", "Validade")} icon={<Clock className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />}><p className="text-[15px]">{t("Hasta el", "Até")} {d(p.valid_until)}.</p></Block>
      </div>
      {p.payment_terms && <Block title={t("Condiciones de pago", "Condições de pagamento")} testId="proposal-payment"><Para text={p.payment_terms} /></Block>}
      {(p.includes || p.excludes) && (
        <div className="grid gap-4 sm:grid-cols-2">
          {p.includes && <Block title={t("Incluye", "Inclui")} testId="proposal-includes"><ul className="space-y-1.5 text-[15px]">{lines(p.includes).map((x, i) => <li key={i} className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" strokeWidth={1.75} aria-hidden="true" />{x}</li>)}</ul></Block>}
          {p.excludes && <Block title={t("No incluye", "Não inclui")} testId="proposal-excludes"><ul className="space-y-1.5 text-[15px]">{lines(p.excludes).map((x, i) => <li key={i} className="flex gap-2"><XCircle className="mt-0.5 h-4 w-4 shrink-0 text-graphite-500" strokeWidth={1.75} aria-hidden="true" />{x}</li>)}</ul></Block>}
        </div>
      )}
      {p.notes && <Block title={t("Observaciones", "Observações")}><Para text={p.notes} /></Block>}

      {v.decision ? (
        <section className={`rounded-2xl border p-5 text-center ${v.decision === "approved" ? "border-emerald-200 bg-emerald-50" : v.decision === "changes" ? "border-amber-200 bg-amber-50" : "border-red-200 bg-red-50"}`} data-testid="proposal-done">
          {v.decision === "approved" ? <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-700" aria-hidden="true" /> : v.decision === "changes" ? <MessageSquareWarning className="mx-auto h-8 w-8 text-amber-700" aria-hidden="true" /> : <XCircle className="mx-auto h-8 w-8 text-red-700" aria-hidden="true" />}
          <p className="mt-2 font-semibold">{v.decision === "approved" ? t("Propuesta aprobada", "Proposta aprovada") : v.decision === "changes" ? t("Cambios solicitados", "Alterações solicitadas") : t("Propuesta rechazada", "Proposta recusada")}{v.decided_at ? ` ${t("el", "em")} ${d(v.decided_at)}` : ""}{v.decided_name ? ` ${t("por", "por")} ${v.decided_name}` : ""}</p>
          <p className="mt-1 text-sm text-graphite-600">{v.decision === "approved" ? t("¡Gracias! Nos vamos a comunicar para los próximos pasos.", "Obrigado! Vamos entrar em contato para os próximos passos.") : v.decision === "changes" ? t("Recibimos sus comentarios. Le enviaremos una versión ajustada.", "Recebemos seus comentários. Enviaremos uma versão ajustada.") : t("Gracias por responder. Si quiere ajustar algo, escríbanos.", "Obrigado por responder. Se quiser ajustar algo, fale com a gente.")}</p>
        </section>
      ) : replaced ? null : (
        <section className="rounded-2xl border border-mist-200 bg-white p-5 sm:p-6 print:hidden">
          <h2 className="font-semibold">{t("¿Qué le pareció la propuesta?", "O que achou da proposta?")}</h2>
          <div className="mt-4"><ClientDecisionForm token={token} total={m(p.total)} version={p.version} lang={lang} /></div>
          <p className="mt-4 flex items-start gap-2 text-xs text-graphite-500"><ShieldCheck className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" /> {t("Su respuesta queda registrada con fecha, hora y la versión de la propuesta. Es una aprobación comercial, no una firma electrónica certificada.", "Sua resposta fica registrada com data, hora e a versão da proposta. É uma aprovação comercial, não uma assinatura eletrônica certificada.")}</p>
        </section>
      )}
    </Shell>
  );
}
