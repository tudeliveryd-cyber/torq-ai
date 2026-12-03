import clsx from "clsx";
import { AlarmClock, Briefcase, CalendarCheck, CalendarClock, CalendarPlus, ClipboardPlus, History, Presentation } from "lucide-react";
import { isOwnPresentation, presentationHref } from "@/lib/presentations";
import { Badge } from "@/components/admin/ui";
import Link from "next/link";
import { RepVisitCard } from "@/components/sales/rep-visit-card";
import { RepInvalid } from "@/components/sales/rep-invalid";
import { repFromToken, todayAsuncion, asuncionParts } from "@/lib/sales";
import { chainDates, chainOf, repData, repSales } from "@/lib/sales-data";
import { STAGE, fmtDateShort, fmtDateTime, fmtDayLong, fmtGs, stageTone } from "@/lib/sales-labels";
import { STAGES } from "@/lib/sales";
import { repLang, tr } from "@/lib/rep-lang";

export const dynamic = "force-dynamic";

const TABS = [
  ["hoy", "Hoy", "Hoje", CalendarCheck],
  ["proximas", "Próximas", "Próximas", CalendarClock],
  ["negocios", "Negocios", "Negócios", Briefcase],
  ["historial", "Historial", "Histórico", History],
  ["ventas", "Ventas", "Vendas", Briefcase],
] as const;

export default async function RepAgenda({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { token } = await params;
  const tab = ((await searchParams).tab ?? "hoy") as (typeof TABS)[number][0];
  const lang = await repLang();
  const t = tr(lang);
  const rep = await repFromToken(token);
  if (!rep) return <RepInvalid lang={lang} />;
  const data = await repData(rep.id);
  if (!data) return <RepInvalid lang={lang} />;
  const { visits } = data;
  const today = todayAsuncion();
  const now = Date.now();
  const pending = visits.filter((v) => v.status === "scheduled");
  const overdue = pending.filter((v) => asuncionParts(v.scheduled_at).date < today || (asuncionParts(v.scheduled_at).date === today && new Date(v.scheduled_at).getTime() < now - 2 * 3600e3));
  const todayList = pending.filter((v) => asuncionParts(v.scheduled_at).date === today);
  const upcoming = pending.filter((v) => asuncionParts(v.scheduled_at).date > today);
  const history = visits.filter((v) => v.status !== "scheduled").sort((a, b) => b.scheduled_at.localeCompare(a.scheduled_at)).slice(0, 100);
  const nextOne = todayList.find((v) => new Date(v.scheduled_at).getTime() >= now);
  const mins = nextOne ? Math.round((new Date(nextOne.scheduled_at).getTime() - now) / 60000) : null;
  const lastOf = (v: (typeof visits)[number]) => {
    const { last } = chainDates(chainOf(v, visits));
    return last ? fmtDateShort(last, lang) : null;
  };
  const sales = tab === "ventas" ? await repSales(rep.id, today) : null;
  const counts = { ventas: sales ? sales.clients.filter((c) => c.status === "active").length : "", hoy: todayList.length + overdue.filter((v) => asuncionParts(v.scheduled_at).date < today).length, proximas: upcoming.length, historial: history.length, negocios: data.deals.filter((d) => d.stage !== "won" && d.stage !== "lost").length };

  // Agrupa as próximas por dia
  const byDay = new Map<string, typeof upcoming>();
  for (const v of upcoming) {
    const d = asuncionParts(v.scheduled_at).date;
    byDay.set(d, [...(byDay.get(d) ?? []), v]);
  }

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[13px] text-graphite-500">{fmtDayLong(new Date().toISOString(), lang)}</p>
        <h1 className="h-display mt-0.5 text-[24px]">{t("Hola", "Olá")}, {rep.name.split(/\s+/)[0]}{rep.is_owner && <span className="ml-2 align-middle rounded-md bg-[#0B0414] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#FFC21A]" data-testid="rep-owner-badge">{t("Dueño", "Dono")}</span>}</h1>
        <Link href={`/v/${token}/nueva`} className="mt-3 flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-brand text-[15px] font-semibold text-white" data-testid="rep-new-visit">
          <CalendarPlus className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          {t("Nueva visita", "Nova visita")}
        </Link>
        <Link href={`/v/${token}/extra`} className="mt-2 flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-mist-200 bg-white text-[15px] font-semibold text-graphite" data-testid="rep-new-extra">
          <ClipboardPlus className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          {t("Registrar visita extra", "Registrar visita extra")}
        </Link>
      </div>

      {/* Lembretes visuais */}
      <div className="space-y-2" data-testid="rep-reminders">
        {overdue.length > 0 && (
          <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-[14px] text-red-900">
            <AlarmClock className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>{overdue.length === 1 ? t("Tiene 1 actividad atrasada.", "Você tem 1 atividade atrasada.") : t(`Tiene ${overdue.length} actividades atrasadas.`, `Você tem ${overdue.length} atividades atrasadas.`)} {t("Registre cómo fue o reprograme.", "Registre como foi ou reagende.")}</span>
          </div>
        )}
        {nextOne && mins !== null && (
          <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-[14px] text-amber-900">
            <CalendarClock className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>
              {t("Próxima", "Próxima")}: <b>{nextOne.business_name}</b> {mins <= 0 ? t("ahora", "agora") : mins < 60 ? t(`en ${mins} min`, `em ${mins} min`) : t(`a las ${asuncionParts(nextOne.scheduled_at).time}`, `às ${asuncionParts(nextOne.scheduled_at).time}`)}.
            </span>
          </div>
        )}
        {!overdue.length && !nextOne && <p className="rounded-2xl border border-mist-200 bg-white px-4 py-3 text-[14px] text-graphite-600">{t("No tiene más actividades para hoy.", "Não tem mais atividades para hoje.")}</p>}
      </div>

      {(() => {
        const decks = data.products.filter((p) => p.active && presentationHref(p));
        return decks.length ? (
          <section className="rounded-2xl border border-mist-200 bg-white p-4" data-testid="rep-presentations">
            <h2 className="text-[13px] font-semibold text-graphite-600">{t("Presentaciones para el cliente", "Apresentações para o cliente")}</h2>
            <div className="mt-2.5 grid gap-2">
              {decks.map((p) => (
                <a key={p.id} href={presentationHref(p, `/v/${token}`)!} {...(isOwnPresentation(presentationHref(p)!) ? {} : { target: "_blank", rel: "noopener noreferrer" })} className="flex min-h-[48px] items-center gap-3 rounded-xl border border-mist-200 px-4 text-[15px] font-semibold">
                  <Presentation className="h-5 w-5 text-brand" strokeWidth={1.75} aria-hidden="true" />
                  {p.name}
                </a>
              ))}
            </div>
          </section>
        ) : null;
      })()}

      <nav className="grid grid-cols-5 gap-1 rounded-xl bg-mist-200/70 p-1" aria-label="Agenda">
        {TABS.map(([k, es, pt]) => (
          <Link
            key={k}
            href={`/v/${token}?tab=${k}`}
            className={clsx("flex min-h-[44px] flex-col items-center justify-center rounded-lg text-[12px] font-semibold leading-tight sm:flex-row sm:gap-1 sm:text-[13px]", tab === k ? "bg-white text-graphite shadow-[0_1px_2px_rgba(16,24,40,.08)]" : "text-graphite-600")}
            data-testid={`rep-tab-${k}`}
          >
            {t(es, pt)}
            <span className="tabular-nums text-graphite-500">{counts[k]}</span>
          </Link>
        ))}
      </nav>

      {tab === "hoy" && (
        <section className="space-y-2.5">
          {overdue.filter((v) => asuncionParts(v.scheduled_at).date < today).map((v) => (
            <RepVisitCard key={v.id} lang={lang} v={v} token={token} overdue last={lastOf(v)} showDate={fmtDateShort(v.scheduled_at, lang).slice(0, 5)} />
          ))}
          {todayList.map((v) => (
            <RepVisitCard key={v.id} lang={lang} v={v} token={token} overdue={overdue.includes(v)} last={lastOf(v)} />
          ))}
          {!todayList.length && !overdue.length && <Empty text={t("Nada agendado para hoy.", "Nada agendado para hoje.")} />}
        </section>
      )}
      {tab === "proximas" && (
        <section className="space-y-5">
          {[...byDay.entries()].map(([d, list]) => (
            <div key={d} className="space-y-2.5">
              <h2 className="text-[13px] font-semibold text-graphite-600">{fmtDayLong(`${d}T12:00:00-03:00`, lang)}</h2>
              {list.map((v) => <RepVisitCard key={v.id} lang={lang} v={v} token={token} last={lastOf(v)} />)}
            </div>
          ))}
          {!upcoming.length && <Empty text={t("No hay actividades en los próximos días.", "Não há atividades nos próximos dias.")} />}
        </section>
      )}
      {tab === "negocios" && (
        <section className="space-y-5" data-testid="rep-deals">
          {STAGES.map((st) => {
            const list = data.deals.filter((d) => d.stage === st);
            if (!list.length) return null;
            return (
              <div key={st} className="space-y-2.5">
                <h2 className="text-[13px] font-semibold text-graphite-600">{STAGE[lang][st]} <span className="tabular-nums text-graphite-500">{list.length}</span></h2>
                {list.map((d) => {
                  const dv = visits.filter((x) => x.deal_id === d.id);
                  const nxt = dv.find((x) => x.status === "scheduled");
                  const target = nxt ?? dv[dv.length - 1];
                  return (
                    <Link key={d.id} href={target ? `/v/${token}/${target.id}` : `/v/${token}`} className="block rounded-2xl border border-mist-200 bg-white p-4">
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-semibold">{d.business_name}</p>
                        <Badge tone={stageTone(d.stage)}>{STAGE[lang][d.stage]}</Badge>
                      </div>
                      <p className="mt-1 text-[13px] text-graphite-600">
                        {d.stage === "won" ? `${t("Cerrado", "Fechado")} ${d.won_at ? fmtDateShort(d.won_at, lang) : ""}${d.won_amount ? ` · ${fmtGs(d.won_amount)}` : ""}` : d.stage === "lost" ? `Motivo: ${d.lost_reason ?? "—"}` : nxt ? `${t("Próximo contacto", "Próximo contato")}: ${fmtDateTime(nxt.scheduled_at, lang)}` : t("Sin próximo contacto", "Sem próximo contato")}
                      </p>
                    </Link>
                  );
                })}
              </div>
            );
          })}
          {!data.deals.length && <Empty text={t("Todavía no tiene negocios asignados.", "Ainda não tem negócios atribuídos.")} />}
        </section>
      )}
      {tab === "ventas" && (
        <section className="space-y-3" data-testid="rep-sales">
          {!sales ? <Empty text={t("No se pudo cargar.", "Não deu para carregar.")} /> : (
            <>
              <div className="grid grid-cols-3 gap-2">
                {sales.byMonth.map((m) => (
                  <div key={m.month} className="rounded-xl border border-mist-200 bg-white p-3" data-testid="rep-com-month">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-graphite-500">{m.month.slice(5, 7)}/{m.month.slice(0, 4)}</p>
                    <p className="mt-1 text-[15px] font-semibold tabular-nums">{fmtGs(m.amount)}</p>
                    <p className="text-[11px] text-graphite-600">{m.pct}% · {t("de", "de")} {fmtGs(m.base)}</p>
                    {m.amount > 0 && <p className={clsx("mt-1 text-[11px] font-semibold", m.paid ? "text-[#1F8F4E]" : "text-amber-700")}>{m.paid ? t("Pagada", "Paga") : t("A cobrar", "A receber")}</p>}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-2" data-testid="rep-com-totals">
                {([[t("Generada", "Gerada"), sales.totals.gen, "rep-com-gen"], [t("Pendiente", "Pendente"), sales.totals.pending, "rep-com-pending"], [t("Pagada", "Paga"), sales.totals.paid, "rep-com-paid"]] as const).map(([l, v, id]) => (
                  <div key={id} className="rounded-xl bg-[#0B0414] p-3 text-white" data-testid={id}>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-white/70">{l}</p>
                    <p className="mt-1 text-[15px] font-semibold tabular-nums">{fmtGs(v)}</p>
                  </div>
                ))}
              </div>
              <p className="text-[13px] text-graphite-600">{t("Total acumulado", "Total acumulado")}: <b>{fmtGs(sales.totals.gen)}</b>. {t("Comisión sobre cada mensualidad pagada por sus clientes.", "Comissão sobre cada mensalidade paga pelos seus clientes.")}</p>
              <h2 className="pt-1 font-semibold">{t("Mis clientes", "Meus clientes")} ({sales.clients.length})</h2>
              {sales.clients.map((c) => (
                <div key={c.id} className="rounded-xl border border-mist-200 bg-white p-3" data-testid="rep-sale-row">
                  <p className="font-semibold">{c.business_name}</p>
                  <p className="text-[13px] text-graphite-600">{[c.system, c.plan, Number(c.amount) > 0 ? `${fmtGs(Number(c.amount))}/${t("mes", "mês")}` : null, c.status !== "active" ? t("Inactivo", "Inativo") : c.blocked_at ? t("Bloqueado", "Bloqueado") : null].filter(Boolean).join(" · ")}</p>
                  <p className="text-[12px] text-graphite-500">{t("Cliente desde", "Cliente desde")} {fmtDateShort(`${String(c.start_date).slice(0, 10)}T12:00:00-03:00`, lang)}</p>
                  <p className="text-[12px] text-graphite-600" data-testid="rep-sale-com">{t("Comisión", "Comissão")}: {fmtGs(c.comGen)}{c.comGen > c.comPaid ? ` · ${t("pendiente", "pendente")} ${fmtGs(c.comGen - c.comPaid)}` : c.comGen ? ` · ${t("pagada", "paga")}` : ""}</p>
                </div>
              ))}
              {!sales.clients.length && <Empty text={t("Todavía no tiene clientes cerrados.", "Ainda não tem clientes fechados.")} />}
            </>
          )}
        </section>
      )}
      {tab === "historial" && (
        <section className="space-y-2.5">
          {history.map((v) => <RepVisitCard key={v.id} lang={lang} v={v} token={token} showDate={fmtDateShort(v.scheduled_at, lang).slice(0, 5)} />)}
          {!history.length && <Empty text={t("Todavía no hay visitas registradas.", "Ainda não há visitas registradas.")} />}
        </section>
      )}
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="rounded-2xl border border-dashed border-mist-200 bg-white px-4 py-10 text-center text-[14px] text-graphite-600">{text}</p>;
}
