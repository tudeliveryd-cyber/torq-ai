import { ArrowLeft, ExternalLink, MapPin, MessageCircle, Phone, Presentation } from "lucide-react";
import { isOwnPresentation, presentationHref } from "@/lib/presentations";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/admin/ui";
import { RepInvalid } from "@/components/sales/rep-invalid";
import { ReportForm, RescheduleForm } from "@/components/sales/rep-forms";
import { asuncionParts, mapsLink, repFromToken, todayAsuncion } from "@/lib/sales";
import { chainDates, chainOf, dealLogsOf, logsOf, repData } from "@/lib/sales-data";
import { ACTION, INTEREST, KIND, STAGE, STATUS, stageTone, fmtDateShort, fmtDateTime, fmtDayLong, fmtTime, interestTone, statusTone } from "@/lib/sales-labels";
import { waLink } from "@/lib/whatsapp";
import { CustomRequestForm } from "@/components/sales/custom-request-form";
import { CUSTOM_STATUS, CUSTOM_STATUS_ES, customTone } from "@/lib/sales-labels";
import { repLang, tr } from "@/lib/rep-lang";

export const dynamic = "force-dynamic";

export default async function RepVisitPage({ params }: { params: Promise<{ token: string; visit: string }> }) {
  const { token, visit: id } = await params;
  const lang = await repLang();
  const t = tr(lang);
  const rep = await repFromToken(token);
  if (!rep) return <RepInvalid lang={lang} />;
  const data = await repData(rep.id);
  const v = data?.visits.find((x) => x.id === id);
  if (!data || !v) notFound();
  const chain = chainOf(v, data.visits);
  const { last, next } = chainDates(chain);
  const deal = v.deal_id ? data.deals.find((d) => d.id === v.deal_id) ?? null : null;
  const [logs, dealLogs] = await Promise.all([logsOf(chain.map((x) => x.id)), deal ? dealLogsOf([deal.id]) : Promise.resolve([])]);
  const products = data.products.filter((p) => v.product_ids.includes(p.id));
  const map = mapsLink(v);
  const { date, time } = asuncionParts(v.scheduled_at);
  const today = todayAsuncion();
  // Migração 35: pedidos de sistema a medida que este vendedor hizo en esta visita
  const { adminClient } = await import("@/lib/supabase/admin");
  const admin = adminClient();
  const { data: customRows } = admin ? await admin.from("sales_custom_requests").select("id, description, status, created_at").eq("visit_id", v.id).eq("rep_id", rep.id).is("deleted_at", null).order("created_at") : { data: [] };
  const customs = (customRows ?? []) as { id: string; description: string; status: string; created_at: string }[];

  return (
    <div className="space-y-4">
      <Link href={`/v/${token}`} className="inline-flex min-h-[40px] items-center gap-1.5 text-[14px] font-medium text-graphite-600">
        <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        Agenda
      </Link>

      <section className="rounded-2xl border border-mist-200 bg-white p-5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={statusTone(v.status)}>{STATUS[lang][v.status]}</Badge>
          <Badge>{KIND[lang][v.kind]}</Badge>
          {v.parent_id && v.kind !== "install" && <Badge tone="brand">Retorno</Badge>}
          {deal && <span data-testid="deal-stage"><Badge tone={stageTone(deal.stage)}>{STAGE[lang][deal.stage]}</Badge></span>}
        </div>
        <h1 className="h-display mt-3 text-[22px] leading-tight" data-testid="visit-title">{v.business_name}</h1>
        <p className="mt-1 text-[15px] text-graphite-600">{fmtDayLong(v.scheduled_at, lang)} · {fmtTime(v.scheduled_at)}</p>
        <dl className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-mist/60 p-3 text-[13px]" data-testid="chain-dates">
          <div><dt className="text-graphite-500">{t("Último contacto", "Último contato")}</dt><dd className="font-semibold">{last ? fmtDateShort(last, lang) : t("Ninguno todavía", "Nenhum ainda")}</dd></div>
          <div><dt className="text-graphite-500">{t("Próximo contacto", "Próximo contato")}</dt><dd className="font-semibold">{next ? fmtDateTime(next, lang) : t("Sin agendar", "Sem agendar")}</dd></div>
        </dl>

        <div className="mt-4 space-y-2 text-[15px]">
          {v.contact_name && <p><span className="text-graphite-500">{t("Contacto", "Contato")}: </span>{v.contact_name}</p>}
          {(v.address || v.city) && <p><span className="text-graphite-500">{t("Dirección", "Endereço")}: </span>{[v.address, v.city].filter(Boolean).join(", ")}</p>}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          {map && (
            <a href={map} target="_blank" rel="noopener noreferrer" className="col-span-2 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-graphite text-[15px] font-semibold text-white" data-testid="open-map">
              <MapPin className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              {t("Abrir en el mapa", "Abrir no mapa")}
            </a>
          )}
          {v.contact_phone && (
            <>
              <a href={`tel:${v.contact_phone.replace(/[^\d+]/g, "")}`} className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-mist-200 bg-white text-[15px] font-semibold">
                <Phone className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                {t("Llamar", "Ligar")}
              </a>
              <a href={waLink(`Hola${v.contact_name ? ` ${v.contact_name.split(/\s+/)[0]}` : ""}, le escribo de Araújo Tech.`, v.contact_phone, "PY")} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#1F8F4E] text-[15px] font-semibold text-white">
                <MessageCircle className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                WhatsApp
              </a>
            </>
          )}
        </div>
      </section>

      {(products.length > 0 || v.instructions) && (
        <section className="rounded-2xl border border-mist-200 bg-white p-5" data-testid="present">
          <h2 className="font-semibold">{v.kind === "install" ? t("Qué instalar", "O que instalar") : t("Qué presentar", "O que apresentar")}</h2>
          {v.instructions && <p className="mt-2 whitespace-pre-line rounded-xl bg-amber-50 px-3 py-2.5 text-[14px] text-amber-900">{v.instructions}</p>}
          <ul className="mt-3 space-y-2">
            {products.map((p) => (
              <li key={p.id} className="rounded-xl border border-mist-200 p-3">
                <p className="font-semibold">{p.name}</p>
                {p.description && <p className="mt-0.5 text-[13px] text-graphite-600">{p.description}</p>}
                {presentationHref(p) && (
                  <a href={presentationHref(p, `/v/${token}/${v.id}`)!} {...(isOwnPresentation(presentationHref(p)!) ? {} : { target: "_blank", rel: "noopener noreferrer" })} className="mt-3 flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-graphite text-[15px] font-semibold text-white" data-testid="present-open">
                    <Presentation className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    {t("Mostrar presentación", "Mostrar apresentação")}
                  </a>
                )}
                {p.link && presentationHref(p) !== p.link && (
                  <a href={p.link} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-[40px] items-center gap-1.5 text-[14px] font-medium text-brand">
                    <ExternalLink className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    {t("Abrir sitio", "Abrir site")}
                  </a>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {v.status !== "canceled" && (
        <section className="rounded-2xl border border-mist-200 bg-white p-5">
          <h2 className="font-semibold">{v.status === "scheduled" ? t("¿Cómo fue?", "Como foi?") : t("Actualizar resultado", "Atualizar resultado")}</h2>
          {v.status !== "scheduled" && (
            <p className="mt-1 text-[13px] text-graphite-600">
              {t("Registrada", "Registrada")}: {STATUS[lang][v.status]}{v.interest ? ` · ${INTEREST[lang][v.interest]}` : ""}. {t("Lo anterior queda en el historial.", "O anterior fica no histórico.")}
            </p>
          )}
          <div className="mt-4">
            <ReportForm lang={lang} token={token} visit={v.id} minDate={today} defaults={{ interest: v.interest, notes: v.result_notes }} dealStage={deal?.stage ?? null} install={v.kind === "install"} products={data.products.filter((p) => p.active).map((p) => ({ id: p.id, name: p.name }))} />
          </div>
        </section>
      )}

      {v.status !== "canceled" && (
        <details className="rounded-2xl border border-mist-200 bg-white" data-testid="rep-custom">
          <summary className="flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-2 px-5 font-semibold [&::-webkit-details-marker]:hidden">
            {t("¿Quiere un sistema a medida?", "Quer um sistema personalizado?")}
            {customs.length > 0 && <span className="text-sm font-medium text-brand">{customs.length} {t("enviado", "enviado")}{customs.length > 1 ? "s" : ""}</span>}
          </summary>
          <div className="space-y-4 border-t border-mist-200 p-5">
            <p className="text-[14px] text-graphite-600">{t("Describa cómo es el sistema que quiere el cliente y agregue fotos (dibujo, papel, captura). El equipo lo analiza para el presupuesto.", "Descreva como é o sistema que o cliente quer e adicione fotos (desenho, papel, print). A equipe analisa para o orçamento.")}</p>
            {customs.map((c) => (
              <div key={c.id} className="rounded-xl bg-mist/60 p-3 text-[14px]" data-testid="rep-custom-item">
                <div className="mb-1 flex items-center justify-between gap-2"><span className="text-[12px] text-graphite-500">{fmtDateTime(c.created_at, lang)}</span><Badge tone={customTone(c.status)}>{(lang === "pt" ? CUSTOM_STATUS : CUSTOM_STATUS_ES)[c.status]}</Badge></div>
                <p className="line-clamp-4 whitespace-pre-line">{c.description}</p>
              </div>
            ))}
            <CustomRequestForm lang={lang} token={token} hidden={{ visit: v.id }} defaults={{ business_name: v.business_name, contact_name: v.contact_name ?? "", contact_phone: v.contact_phone ?? "" }} />
          </div>
        </details>
      )}

      {v.status === "scheduled" && (
        <section className="rounded-2xl border border-mist-200 bg-white p-5">
          <h2 className="font-semibold">{t("Reprogramar", "Reagendar")}</h2>
          <p className="mt-1 text-[13px] text-graphite-600">{t("¿El cliente cambió la fecha? Elija la nueva y queda registrado.", "O cliente mudou a data? Escolha a nova e fica registrado.")}</p>
          <div className="mt-4"><RescheduleForm lang={lang} token={token} visit={v.id} date={date < today ? today : date} time={time} minDate={today} /></div>
        </section>
      )}

      <section className="rounded-2xl border border-mist-200 bg-white p-5" data-testid="chain-history">
        <h2 className="font-semibold">{t("Historial con este cliente", "Histórico com este cliente")}</h2>
        <ol className="mt-3 space-y-3">
          {chain.map((x) => (
            <li key={x.id} className={`rounded-xl border p-3 ${x.id === v.id ? "border-brand" : "border-mist-200"}`}>
              <div className="flex items-center justify-between gap-2">
                <Link href={`/v/${token}/${x.id}`} className="text-[14px] font-semibold">{KIND[lang][x.kind]} · {fmtDateTime(x.scheduled_at, lang)}</Link>
                <Badge tone={statusTone(x.status)}>{STATUS[lang][x.status]}</Badge>
              </div>
              {(x.interest || x.did_demo || x.sent_proposal) && (
                <p className="mt-1 flex flex-wrap gap-1.5">
                  {x.interest && <Badge tone={interestTone(x.interest)}>{INTEREST[lang][x.interest]}</Badge>}
                  {x.did_demo && <Badge>{t("Demostración", "Demonstração")}</Badge>}
                  {x.sent_proposal && <Badge>{t("Propuesta enviada", "Proposta enviada")}</Badge>}
                </p>
              )}
              {x.result_notes && <p className="mt-1.5 whitespace-pre-line text-[14px] text-graphite">{x.result_notes}</p>}
              <ul className="mt-2 space-y-1 border-t border-mist-200 pt-2 text-[12px] text-graphite-500">
                {logs.filter((l) => l.visit_id === x.id).map((l) => (
                  <li key={l.id}>{fmtDateTime(l.created_at, lang)} · {ACTION[lang][l.action as keyof typeof ACTION.es] ?? l.action}{l.detail ? `: ${l.detail}` : ""}</li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
        {dealLogs.some((l) => l.to_stage) && (
          <div className="mt-4 border-t border-mist-200 pt-3" data-testid="deal-stage-history">
            <h3 className="text-[13px] font-semibold text-graphite-600">{t("Etapas del negocio", "Etapas do negócio")}</h3>
            <ul className="mt-2 space-y-1 text-[12px] text-graphite-500">
              {dealLogs.filter((l) => l.to_stage).map((l) => (
                <li key={l.id}>{fmtDateTime(l.created_at, lang)} · {l.detail}</li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
