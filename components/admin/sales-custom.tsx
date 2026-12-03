"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, FileText, ImagePlus, Link2, Loader2, MessageCircle, Plus, Rocket, Send, Sparkles, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { CopyText } from "@/components/admin/copy-text";
import { waLink } from "@/lib/whatsapp";
import { keepForm } from "@/lib/use-keep-form";
import { Alert, Field, Input, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  addCustomPhoto, attachCustomFile, setCustomLogo, retryProposalTranslation, convertProposal, saveCustomRequest, createCustomShareLink, generateCustomReport, pollCustomReport, renewProposalLink, saveProposalDefaults,
  scheduleProposalFollowUp, updateCustomQuote, type CustomState, type ShareResult,
} from "@/app/actions/sales-custom";
import { shrinkPhoto } from "@/components/sales/custom-request-form";
import { CUSTOM_STATUS } from "@/lib/sales-labels";
import {
  CURRENCIES, CURRENCY_LABEL, MANUAL_STATUS, computeTotals, fmtMoney, internalCosts, roundMoney, saleHourRate,
  type Currency, type ExtraItem, type ModuleInfo, type QuoteItem,
} from "@/lib/proposal";
import type { CustomReport } from "@/lib/ai/custom-report";

const area = "block w-full rounded-lg border border-mist-200 bg-white px-3.5 py-3 text-[15px]";
const label = "text-[11px] font-semibold uppercase tracking-[0.06em] text-graphite-500";
const digits = (v: string) => v.replace(/\D/g, "").slice(0, 13);
const dots = (v: string | number) => (v === "" || v === null || v === undefined ? "" : Number(v).toLocaleString("es-PY"));

type Item = { title: string; description: string; amount: string; hours?: number; manual?: boolean };
type Extra = { title: string; description: string; amount: string; monthly?: boolean };
type Mod = { name: string; description: string; features: string };

/** Editor completo da proposta: cenários da IA, itens, adicionais, desconto, condições, textos e custos internos. */
export function ProposalEditor(p: {
  id: string; status: string; currency: Currency; costHour: number; marginPct: number; otherCosts: number;
  items: QuoteItem[] | null; extras: ExtraItem[] | null; discountType: string | null; discountValue: number | null;
  days: number | null; validDays: number; paymentTerms: string | null; includes: string | null; excludes: string | null; notes: string | null;
  projectName: string | null; intro: string | null; techSpec: string | null; technologies: string | null; modules: ModuleInfo[] | null;
  report: CustomReport | null; scenario: string | null; amount: number | null; sentVersion: number;
}) {
  const router = useRouter();
  const [currency, setCurrency] = useState<Currency>(p.currency);
  const [cost, setCost] = useState(String(Math.round(p.costHour || 0) || ""));
  const [margin, setMargin] = useState(String(p.marginPct ?? 40));
  const [other, setOther] = useState(String(Math.round(p.otherCosts || 0) || ""));
  const rate = saleHourRate(Number(cost) || 0, Number(margin) || 0, currency);
  const calc = (h: number | undefined, r = rate) => (h && r ? String(roundMoney(h * r, currency)) : "");
  const [items, setItems] = useState<Item[]>((p.items ?? []).map((i) => ({ ...i, amount: i.amount ? String(i.amount) : "" })));
  const [extras, setExtras] = useState<Extra[]>((p.extras ?? []).map((e) => ({ ...e, amount: e.amount ? String(e.amount) : "" })));
  const [dType, setDType] = useState(p.discountType ?? "");
  const [dValue, setDValue] = useState(p.discountValue ? String(p.discountValue) : "");
  const [scenario, setScenario] = useState(p.scenario ?? "");
  const [mods, setMods] = useState<Mod[]>((p.modules ?? []).map((m) => ({ name: m.name, description: m.description, features: (Array.isArray(m.features) ? m.features : []).join("\n") })));

  // Mudou custo da hora ou margem: todos os itens calculados por horas acompanham; os mudados à mão ficam fixos
  const reprice = (c: string, m: string, cur = currency) => {
    const r = saleHourRate(Number(c) || 0, Number(m) || 0, cur);
    setItems((l) => l.map((i) => (i.hours && !i.manual ? { ...i, amount: r ? String(roundMoney(i.hours * r, cur)) : "" } : i)));
  };
  const scen = (k: "min" | "rec" | "max") => {
    const r = p.report;
    if (!r) return;
    const key = `hours_${k}` as const;
    const fromModules = (r.modules ?? []).filter((m) => m.features?.length);
    const next: Item[] = fromModules.length
      ? fromModules.map((m) => {
        const h = (m.features ?? []).reduce((t, f) => t + (Number(f[key]) || 0), 0);
        return { title: m.name, description: m.description, hours: h, amount: calc(h) };
      })
      : (r.quote_items ?? []).map((x) => ({ title: x.title, description: x.description, hours: x.hours, amount: calc(x.hours) }));
    setItems(next);
    setScenario(k);
    if (!mods.length && r.modules?.length) setMods(r.modules.map((m) => ({ name: m.name, description: m.description, features: (m.features ?? []).map((f) => f.name).join("\n") })));
  };
  const addMaintenance = () => {
    const mt = p.report?.maintenance;
    if (!mt?.hours_month) return;
    setExtras((l) => [...l.filter((e) => !/manten/i.test(e.title)), { title: "Mantenimiento y soporte mensual", description: `Hasta ${mt.hours_month} horas por mes de soporte, ajustes y actualizaciones.`, amount: calc(mt.hours_month), monthly: true }]);
  };
  const setItem = (k: number, f: Partial<Item>) => setItems((l) => l.map((x, j) => (j === k ? { ...x, ...f } : x)));
  const setHours = (k: number, v: string) => {
    const h = Math.min(10000, Number(v.replace(",", ".").replace(/[^\d.]/g, "")) || 0);
    setItem(k, h ? { hours: h, manual: false, amount: calc(h) || items[k].amount } : { hours: undefined });
  };
  const setExtra = (k: number, f: Partial<Extra>) => setExtras((l) => l.map((x, j) => (j === k ? { ...x, ...f } : x)));
  const filled = items.filter((i) => i.title.trim());
  const extrasFilled = extras.filter((e) => e.title.trim());
  const t = computeTotals(filled.map((i) => ({ amount: Number(i.amount) || 0 })), extrasFilled.map((e) => ({ ...e, amount: Number(e.amount) || 0 })), dType || null, Number(dValue) || 0);
  const ic = internalCosts(filled, Number(cost) || 0, Number(other) || 0, t.total);
  const low = t.total > 0 && ic.marginPct < (Number(margin) || 0) - 5;
  const report = p.report;
  const sc = report ? (["min", "rec", "max"] as const).map((k) => {
    const key = `hours_${k}` as const;
    const h = (report.modules ?? []).reduce((a, m) => a + (m.features ?? []).reduce((b, f) => b + (Number(f[key]) || 0), 0), 0);
    return { k, h, v: roundMoney(h * rate, currency), d: k === "min" ? report.days_min : k === "max" ? report.days_max : report.days_rec };
  }).filter((x) => x.h > 0) : [];

  const [state, action] = useActionState<CustomState, FormData>(async (prev, fd) => {
    const r = await updateCustomQuote(prev, fd);
    if (r.ok) router.refresh();
    return r;
  }, {});
  const money = (n: number) => fmtMoney(n, currency);

  return (
    <form onSubmit={keepForm(action)} className="space-y-5" data-testid="custom-quote">
      <input type="hidden" name="id" value={p.id} />
      <input type="hidden" name="status_was" value={p.status} />
      <input type="hidden" name="quote_items" value={JSON.stringify(filled.map((i) => ({ ...i, amount: Number(i.amount) || 0 })))} />
      <input type="hidden" name="extras" value={JSON.stringify(extrasFilled.map((e) => ({ ...e, amount: Number(e.amount) || 0 })))} />
      <input type="hidden" name="modules" value={JSON.stringify(mods.filter((m) => m.name.trim()).map((m) => ({ name: m.name, description: m.description, features: m.features.split("\n").map((x) => x.trim()).filter(Boolean) })))} />
      <input type="hidden" name="scenario" value={scenario} />
      <input type="hidden" name="cost_hour" value={cost} />
      <input type="hidden" name="margin_pct" value={margin} />
      <input type="hidden" name="other_costs" value={other} />
      {!filled.length && <input type="hidden" name="quote_amount" value={p.amount ?? ""} />}

      {/* Parâmetros de preço */}
      <section className="rounded-xl border border-brand/20 bg-gradient-to-br from-brand/[0.06] to-white p-3.5" data-testid="custom-rate">
        <p className="text-sm font-semibold">Parâmetros de preço <span className="font-normal text-graphite-500">(só a equipe vê)</span></p>
        <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <label className="block"><span className={label}>Moeda</span>
            <Select name="currency" value={currency} onChange={(e) => { const c = e.target.value as Currency; setCurrency(c); reprice(cost, margin, c); }} className="mt-0.5" data-testid="custom-currency">
              {CURRENCIES.map((c) => <option key={c} value={c}>{CURRENCY_LABEL[c]}</option>)}
            </Select>
          </label>
          <label className="block"><span className={label}>Custo da hora</span>
            <Input value={dots(cost)} onChange={(e) => { const v = digits(e.target.value); setCost(v); reprice(v, margin); }} inputMode="numeric" className="mt-0.5 tabular-nums" data-testid="custom-cost-input" />
          </label>
          <label className="block"><span className={label}>Margem (%)</span>
            <Input value={margin} onChange={(e) => { const v = e.target.value.replace(/[^\d]/g, "").slice(0, 2); setMargin(v); reprice(cost, v); }} inputMode="numeric" className="mt-0.5 tabular-nums" data-testid="custom-margin-input" />
          </label>
          <div><span className={label}>Valor da hora (venda)</span>
            <p className="mt-0.5 flex h-11 items-center rounded-lg bg-white px-3 font-semibold tabular-nums" data-testid="custom-rate-value">{rate ? money(rate) : "—"}</p>
          </div>
        </div>
        <p className="mt-2 text-xs text-graphite-600">Valor da hora = custo ÷ (1 − margem). Mudou aqui, todos os itens por horas e o total mudam na hora. Item com valor mudado à mão fica fixo.</p>
      </section>

      {/* Cenários da IA */}
      {sc.length > 0 && (
        <section className="space-y-2" data-testid="custom-scenarios">
          <p className="text-sm font-semibold">Cenários da IA <span className="font-normal text-graphite-500">(toque para montar os itens)</span></p>
          <div className="grid gap-2 sm:grid-cols-3">
            {sc.map((x) => (
              <button key={x.k} type="button" onClick={() => scen(x.k)} className={`rounded-xl border p-3 text-left ${scenario === x.k ? "border-brand bg-brand/5 ring-1 ring-brand" : "border-mist-200 bg-white"}`} data-testid={`custom-scenario-${x.k}`}>
                <span className={label}>{x.k === "min" ? "Mínimo" : x.k === "rec" ? "Recomendado" : "Máximo"}</span>
                <span className="mt-1 block text-[18px] font-semibold tabular-nums">{money(x.v)}</span>
                <span className="block text-xs text-graphite-500">{x.h} h{x.d ? ` · ${x.d} dias` : ""}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Itens */}
      <section className="space-y-3" data-testid="custom-items">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold">Itens do investimento <span className="font-normal text-graphite-500">(o cliente vê cada um com o valor)</span></p>
          {report && !sc.length && (report.quote_items?.length ?? 0) > 0 && (
            <button type="button" onClick={() => scen("rec")} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-brand/30 bg-brand/5 px-3 text-sm font-semibold text-brand" data-testid="custom-use-suggested">
              <Sparkles className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Usar itens da IA
            </button>
          )}
        </div>
        {items.map((it, k) => (
          <div key={k} className={`rounded-xl border bg-white p-3 shadow-[0_1px_2px_rgba(16,24,40,.04)] ${it.manual ? "border-amber-300" : "border-mist-200"}`} data-testid="custom-item">
            <div className="flex items-start gap-2.5">
              <span className="mt-2 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0B0414] text-[11px] font-semibold text-[#FFC21A]">{k + 1}</span>
              <div className="min-w-0 flex-1"><Input value={it.title} onChange={(e) => setItem(k, { title: e.target.value })} placeholder="Item (ex.: Configurador visual)" maxLength={160} aria-label="Item" className="font-semibold" data-testid="custom-item-title" /></div>
              <button type="button" onClick={() => setItems((l) => l.filter((_, j) => j !== k))} className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-mist-200 bg-white text-graphite-500" aria-label="Remover item">
                <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
            <div className="mt-2 space-y-2">
              <textarea value={it.description} onChange={(e) => setItem(k, { description: e.target.value })} rows={2} maxLength={1500} placeholder="Descrição para o cliente" aria-label="Descrição" className="block w-full rounded-lg border border-mist-200 bg-white px-3 py-2 text-[14px]" data-testid="custom-item-desc" />
              <div className="grid grid-cols-[92px_1fr] gap-2">
                <label className="block"><span className={label}>Horas</span>
                  <Input value={it.hours ?? ""} onChange={(e) => setHours(k, e.target.value)} inputMode="decimal" placeholder="—" className="mt-0.5 tabular-nums" data-testid="custom-item-hours-input" />
                </label>
                <label className="block"><span className={label}>Valor</span>
                  <Input value={dots(it.amount)} onChange={(e) => setItem(k, { amount: digits(e.target.value), manual: !!it.hours })} inputMode="numeric" placeholder="0" className="mt-0.5 font-semibold tabular-nums" aria-label="Valor" data-testid="custom-item-amount" />
                </label>
              </div>
              {it.hours ? (
                it.manual ? (
                  <p className="text-xs text-amber-800" data-testid="custom-item-manual">
                    Valor fixo (mudado à mão). <button type="button" onClick={() => setItem(k, { amount: calc(it.hours), manual: false })} className="font-semibold underline" data-testid="custom-item-recalc">Voltar a {it.hours} h × hora</button>
                  </p>
                ) : <p className="text-xs text-graphite-500" data-testid="custom-item-hours">{it.hours} h × {rate ? money(rate) : "valor da hora"}</p>
              ) : null}
            </div>
          </div>
        ))}
        <button type="button" onClick={() => setItems((l) => [...l, { title: "", description: "", amount: "" }])} className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-mist-200 bg-white px-3 text-sm font-medium" data-testid="custom-item-add">
          <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Adicionar item
        </button>
      </section>

      {/* Serviços adicionais */}
      <section className="space-y-2" data-testid="custom-extras">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold">Serviços adicionais <span className="font-normal text-graphite-500">(hospedagem, manutenção, treinamento extra…)</span></p>
          {report?.maintenance?.hours_month ? (
            <button type="button" onClick={addMaintenance} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-brand/30 bg-brand/5 px-2.5 text-xs font-semibold text-brand" data-testid="custom-add-maintenance">
              <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" /> Manutenção sugerida ({report.maintenance.hours_month} h/mês)
            </button>
          ) : null}
        </div>
        {extras.map((e, k) => (
          <div key={k} className="grid gap-2 rounded-xl border border-mist-200 bg-white p-3 sm:grid-cols-[1fr_150px_auto]" data-testid="custom-extra">
            <div className="space-y-2">
              <Input value={e.title} onChange={(ev) => setExtra(k, { title: ev.target.value })} placeholder="Serviço (ex.: Hospedaje anual)" maxLength={160} aria-label="Serviço" data-testid="custom-extra-title" />
              <Input value={e.description} onChange={(ev) => setExtra(k, { description: ev.target.value })} placeholder="Descrição (opcional)" maxLength={800} aria-label="Descrição do serviço" />
            </div>
            <div className="space-y-1.5">
              <Input value={dots(e.amount)} onChange={(ev) => setExtra(k, { amount: digits(ev.target.value) })} inputMode="numeric" placeholder="Valor" className="font-semibold tabular-nums" aria-label="Valor do serviço" data-testid="custom-extra-amount" />
              <label className="flex items-center gap-2 text-xs text-graphite-600"><input type="checkbox" checked={!!e.monthly} onChange={(ev) => setExtra(k, { monthly: ev.target.checked })} data-testid="custom-extra-monthly" /> Mensal</label>
            </div>
            <button type="button" onClick={() => setExtras((l) => l.filter((_, j) => j !== k))} className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-mist-200 bg-white text-graphite-500" aria-label="Remover serviço">
              <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        ))}
        <button type="button" onClick={() => setExtras((l) => [...l, { title: "", description: "", amount: "" }])} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-dashed border-mist-200 bg-white px-3 text-sm font-medium" data-testid="custom-extra-add">
          <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Adicionar serviço
        </button>
      </section>

      {/* Desconto e totais */}
      <section className="grid gap-3 sm:grid-cols-2">
        <div className="grid grid-cols-2 content-start gap-2">
          <label className="block"><span className={label}>Desconto</span>
            <Select name="discount_type" value={dType} onChange={(e) => setDType(e.target.value)} className="mt-0.5" data-testid="custom-discount-type">
              <option value="">Sem desconto</option>
              <option value="pct">Porcentagem (%)</option>
              <option value="amount">Valor fixo</option>
            </Select>
          </label>
          <label className="block"><span className={label}>{dType === "pct" ? "%" : "Valor"}</span>
            <Input name="discount_value" value={dType === "pct" ? dValue : dots(dValue)} onChange={(e) => setDValue(dType === "pct" ? e.target.value.replace(/[^\d.]/g, "").slice(0, 5) : digits(e.target.value))} disabled={!dType} inputMode="decimal" className="mt-0.5 tabular-nums" data-testid="custom-discount-value" />
          </label>
        </div>
        <div className="rounded-xl bg-[#0B0414] p-4 text-white" data-testid="custom-items-total">
          <div className="space-y-0.5 text-[13px] text-white/70">
            <p className="flex justify-between"><span>Subtotal</span><span className="tabular-nums">{money(t.subtotal)}</span></p>
            {t.discount > 0 && <p className="flex justify-between text-[#FFC21A]"><span>Desconto</span><span className="tabular-nums">− {money(t.discount)}</span></p>}
          </div>
          <div className="mt-1.5 flex items-end justify-between">
            <span className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#FFC21A]">Total</span>
            <span className="h-display text-[26px] tabular-nums">{money(t.total)}</span>
          </div>
          {t.monthly > 0 && <p className="mt-1 text-right text-[12px] text-white/70">+ {money(t.monthly)} por mês</p>}
        </div>
      </section>

      {/* Custos internos */}
      <section className={`rounded-xl border p-3.5 ${low ? "border-red-200 bg-red-50/60" : "border-emerald-200 bg-emerald-50/50"}`} data-testid="custom-internal">
        <p className="text-sm font-semibold">Custos internos e margem <span className="font-normal text-graphite-500">(nunca aparece para o cliente)</span></p>
        <div className="mt-2 grid grid-cols-2 gap-2 text-sm sm:grid-cols-5">
          <div><span className={label}>Horas</span><p className="font-semibold tabular-nums">{ic.hours} h</p></div>
          <label className="block"><span className={label}>Outros custos</span>
            <Input value={dots(other)} onChange={(e) => setOther(digits(e.target.value))} inputMode="numeric" placeholder="0" className="mt-0.5 h-9 tabular-nums" data-testid="custom-other-costs" />
          </label>
          <div><span className={label}>Custo total</span><p className="font-semibold tabular-nums" data-testid="custom-cost-total">{money(ic.cost)}</p></div>
          <div><span className={label}>Lucro</span><p className="font-semibold tabular-nums">{money(ic.profit)}</p></div>
          <div><span className={label}>Margem real</span><p className={`font-semibold tabular-nums ${low ? "text-red-700" : "text-emerald-800"}`} data-testid="custom-real-margin">{ic.marginPct}%</p></div>
        </div>
        {low && <p className="mt-1.5 text-xs text-red-800">A margem ficou abaixo da desejada ({margin}%). Confira o desconto ou os valores mudados à mão.</p>}
      </section>

      {/* Textos da proposta */}
      <details className="rounded-xl border border-mist-200 bg-white" open={!p.sentVersion} data-testid="custom-texts">
        <summary className="flex min-h-[48px] cursor-pointer list-none items-center px-3.5 text-sm font-semibold [&::-webkit-details-marker]:hidden">Textos da proposta (o cliente lê em espanhol)</summary>
        <div className="grid gap-3 border-t border-mist-200 p-3.5 sm:grid-cols-2">
          <Field label="Nome do projeto" className="sm:col-span-2"><Input name="project_name" defaultValue={p.projectName ?? ""} maxLength={160} data-testid="custom-project-name" /></Field>
          <Field label="Apresentação e objetivo" className="sm:col-span-2"><textarea name="intro" rows={4} maxLength={4000} defaultValue={p.intro ?? ""} className={area} data-testid="custom-intro" /></Field>
          <Field label="Especificação técnica" className="sm:col-span-2"><textarea name="tech_spec" rows={6} maxLength={12000} defaultValue={p.techSpec ?? ""} className={area} data-testid="custom-tech-spec" /></Field>
          <Field label="Tecnologias" className="sm:col-span-2"><Input name="technologies" defaultValue={p.technologies ?? ""} maxLength={1000} placeholder="Ex.: Next.js, PostgreSQL, Three.js" /></Field>
          <div className="space-y-2 sm:col-span-2" data-testid="custom-modules">
            <p className="text-sm font-medium">Módulos e funcionalidades</p>
            {mods.map((m, k) => (
              <div key={k} className="grid gap-2 rounded-lg border border-mist-200 bg-mist/30 p-2.5">
                <div className="flex gap-2">
                  <Input value={m.name} onChange={(e) => setMods((l) => l.map((x, j) => (j === k ? { ...x, name: e.target.value } : x)))} placeholder="Módulo" maxLength={160} className="font-semibold" aria-label="Módulo" />
                  <button type="button" onClick={() => setMods((l) => l.filter((_, j) => j !== k))} className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-mist-200 bg-white text-graphite-500" aria-label="Remover módulo"><Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /></button>
                </div>
                <Input value={m.description} onChange={(e) => setMods((l) => l.map((x, j) => (j === k ? { ...x, description: e.target.value } : x)))} placeholder="Descrição" maxLength={1000} aria-label="Descrição do módulo" />
                <textarea value={m.features} onChange={(e) => setMods((l) => l.map((x, j) => (j === k ? { ...x, features: e.target.value } : x)))} rows={3} placeholder="Uma funcionalidade por linha" className="block w-full rounded-lg border border-mist-200 bg-white px-3 py-2 text-[14px]" aria-label="Funcionalidades" />
              </div>
            ))}
            <button type="button" onClick={() => setMods((l) => [...l, { name: "", description: "", features: "" }])} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-dashed border-mist-200 bg-white px-3 text-sm font-medium"><Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Adicionar módulo</button>
          </div>
          <Field label="O que está incluído"><textarea name="includes" rows={4} maxLength={3000} defaultValue={p.includes ?? ""} className={area} placeholder="• Instalación y capacitación" /></Field>
          <Field label="O que não está incluído"><textarea name="excludes" rows={4} maxLength={3000} defaultValue={p.excludes ?? ""} className={area} placeholder="• Hardware y equipos" /></Field>
        </div>
      </details>

      {/* Condições */}
      <section className="grid gap-3 sm:grid-cols-3">
        <Field label="Prazo de entrega (dias)"><Input name="quote_days" inputMode="numeric" defaultValue={p.days ? String(p.days) : ""} placeholder="Ex.: 45" data-testid="custom-days" /></Field>
        <Field label="Validade da proposta (dias)"><Input name="valid_days" inputMode="numeric" defaultValue={String(p.validDays || 15)} data-testid="custom-valid-days" /></Field>
        <Field label="Status">
          <Select name="status" defaultValue={(MANUAL_STATUS as readonly string[]).includes(p.status) ? p.status : ""} data-testid="custom-status">
            {!(MANUAL_STATUS as readonly string[]).includes(p.status) && <option value="">{CUSTOM_STATUS[p.status] ?? p.status}</option>}
            {MANUAL_STATUS.map((k) => <option key={k} value={k}>{CUSTOM_STATUS[k]}</option>)}
          </Select>
        </Field>
        <Field label="Condições de pagamento" className="sm:col-span-3"><textarea name="payment_terms" rows={2} maxLength={2000} defaultValue={p.paymentTerms ?? ""} className={area} placeholder="Ex.: 50% al aprobar y 50% en la entrega. Transferencia bancaria." data-testid="custom-payment" /></Field>
        <Field label="Observações" optional="opcional" className="sm:col-span-3"><textarea name="quote_notes" rows={2} maxLength={2000} defaultValue={p.notes ?? ""} className={area} /></Field>
      </section>

      {state.error && <Alert>{state.error}</Alert>}
      {state.ok && state.message && <Alert tone="success">{state.message}</Alert>}
      <SubmitButton data-testid="custom-quote-save" pendingLabel="Salvando…">Salvar proposta</SubmitButton>
    </form>
  );
}

/** Reduz o logo mantendo o fundo transparente (PNG, até 800 px). */
async function shrinkLogo(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fail; i.src = url; });
    for (const max of [800, 600, 400]) {
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.naturalWidth * k));
      c.height = Math.max(1, Math.round(img.naturalHeight * k));
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/png"));
      if (blob && blob.size <= 1500 * 1024) return blob;
    }
    throw new Error("too_big");
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Logo do cliente: aparece no link e no PDF da proposta (a partir da próxima versão enviada). */
export function CustomLogo({ id, url }: { id: string; url: string | null }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const send = async (fd: FormData) => {
    setBusy(true);
    setError(null);
    try {
      fd.append("request_id", id);
      const r = await setCustomLogo(fd);
      if (r.error) setError(r.error);
    } catch {
      setError("Não foi possível enviar o logo.");
    } finally {
      setBusy(false);
      router.refresh();
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-mist-200 p-3" data-testid="custom-logo">
      <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-mist-200 bg-white">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {url ? <img src={url} alt="Logo do cliente" className="max-h-full max-w-full object-contain" data-testid="custom-logo-img" /> : <ImagePlus className="h-5 w-5 text-graphite-500" strokeWidth={1.75} aria-hidden="true" />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">Logo do cliente</p>
        <p className="text-xs text-graphite-500">Aparece no link e no PDF da proposta. PNG com fundo transparente fica melhor.</p>
        {error && <p className="mt-1 text-sm text-red-700">{error}</p>}
      </div>
      <div className="flex gap-2">
        <button type="button" disabled={busy} onClick={() => input.current?.click()} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-mist-200 bg-white px-3 text-sm font-medium" data-testid="custom-logo-btn">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ImagePlus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />}
          {busy ? "Enviando…" : url ? "Trocar" : "Enviar logo"}
        </button>
        {url && <button type="button" disabled={busy} onClick={() => { const fd = new FormData(); fd.append("remove", "1"); void send(fd); }} className="inline-flex h-9 items-center rounded-lg border border-mist-200 px-3 text-sm font-medium text-graphite-600" data-testid="custom-logo-remove">Tirar</button>}
      </div>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" data-testid="custom-logo-input"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          const blob = await shrinkLogo(file).catch(() => null);
          if (!blob) { setError("O logo não pôde ser lido. Use uma imagem PNG ou JPG."); return; }
          const fd = new FormData();
          fd.append("logo", new File([blob], "logo.png", { type: "image/png" }));
          await send(fd);
        }} />
    </div>
  );
}

/** Situação da versão em português (link e PDF), com "Traduzir de novo" quando falhou. */
export function ProposalTranslation({ id, status }: { id: string; status: "ready" | "pending" | "failed" | "none" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    if (status !== "pending") return;
    const t = setTimeout(() => router.refresh(), 15000);
    return () => clearTimeout(t);
  }, [status, router]);
  const label = { ready: "Versão em português pronta", pending: "Traduzindo para o português…", failed: "A tradução para o português falhou", none: "Sem versão em português" }[status];
  return (
    <div className={`flex flex-wrap items-center gap-2 rounded-lg px-3 py-2 text-xs ${status === "ready" ? "bg-emerald-50 text-emerald-900" : status === "pending" ? "bg-mist text-graphite-600" : "bg-amber-50 text-amber-900"}`} data-testid="proposal-translation" data-status={status}>
      {status === "pending" && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
      <span className="flex-1">{msg?.text ?? label}</span>
      {(status === "failed" || status === "none") && !msg?.ok && (
        <button type="button" disabled={busy} className="inline-flex h-8 items-center rounded-md border border-current/20 bg-white px-2.5 font-semibold" data-testid="proposal-translate-retry"
          onClick={async () => {
            setBusy(true);
            const fd = new FormData();
            fd.append("id", id);
            const r = await retryProposalTranslation(fd).catch(() => ({ error: "Não foi possível traduzir agora." }) as const);
            setMsg(r && "ok" in r && r.ok ? { ok: true, text: r.message ?? "Traduzindo…" } : { ok: false, text: (r as { error?: string }).error ?? "Não foi possível traduzir agora." });
            setBusy(false);
            router.refresh();
          }}>
          {busy ? "…" : "Traduzir de novo"}
        </button>
      )}
    </div>
  );
}

/** Adicionar mais fotos a um pedido que já existe. */
export function CustomAddPhotos({ id }: { id: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <button type="button" disabled={busy} onClick={() => input.current?.click()} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-mist-200 bg-white px-3 text-sm font-medium" data-testid="custom-more-photos">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ImagePlus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />}
        {busy ? "Enviando…" : "Adicionar fotos"}
      </button>
      <input ref={input} type="file" accept="image/*" multiple className="hidden"
        onChange={async (e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (!files.length) return;
          setBusy(true);
          setError(null);
          try {
            for (const file of files) {
              const blob = await shrinkPhoto(file);
              const fd = new FormData();
              fd.append("request_id", id);
              fd.append("photo", new File([blob], "foto.jpg", { type: "image/jpeg" }));
              const r = await addCustomPhoto(fd);
              if (r.error) { setError(r.error); break; }
            }
          } catch {
            setError("Não foi possível enviar a foto.");
          } finally {
            setBusy(false);
            router.refresh();
          }
        }} />
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}

/** Documentos (PDF, Word, texto): vão direto do navegador para o armazenamento e o servidor confere. */
export function CustomFileUpload({ id }: { id: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <div>
      <button type="button" disabled={busy} onClick={() => input.current?.click()} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-mist-200 bg-white px-3 text-sm font-medium" data-testid="custom-spec-btn">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <FileText className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />}
        {busy ? "Enviando…" : "Anexar documento (PDF, Word)"}
      </button>
      <input ref={input} type="file" multiple accept="application/pdf,.pdf,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.txt,text/plain" className="hidden" data-testid="custom-spec-input"
        onChange={async (e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (!files.length) return;
          setMsg(null);
          setBusy(true);
          try {
            for (const file of files) {
              const low = file.name.toLowerCase();
              const ext = low.endsWith(".docx") ? "docx" : low.endsWith(".txt") ? "txt" : "pdf";
              if (file.size > 10 * 1024 * 1024) { setMsg({ ok: false, text: `${file.name} passa de 10 MB.` }); continue; }
              const path = `${id}/doc-${crypto.randomUUID()}.${ext}`;
              const type = ext === "pdf" ? "application/pdf" : ext === "docx" ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : "text/plain";
              const { error } = await createClient().storage.from("sales-custom").upload(path, await file.arrayBuffer(), { contentType: type, upsert: false });
              if (error) throw error;
              const fd = new FormData();
              fd.append("request_id", id);
              fd.append("path", path);
              fd.append("name", file.name);
              const r = await attachCustomFile(fd);
              setMsg(r.error ? { ok: false, text: r.error } : { ok: true, text: r.message ?? "Arquivo anexado." });
              if (r.error) break;
            }
          } catch {
            setMsg({ ok: false, text: "Não foi possível enviar o arquivo. Se for a primeira vez, confira se a migração 38 já foi rodada." });
          } finally {
            setBusy(false);
            router.refresh();
          }
        }} />
      {msg && <p className={msg.ok ? "mt-2 text-sm text-emerald-700" : "mt-2 text-sm text-red-700"} data-testid="custom-spec-msg">{msg.text}</p>}
    </div>
  );
}

/** “Analisar projeto com IA”. */
export function CustomReportButton({ id, has, pending: startPending = false }: { id: string; has: boolean; pending?: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(startPending);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [secs, setSecs] = useState(0);
  // Enquanto a análise roda em segundo plano, consulta a cada 5 segundos
  useEffect(() => {
    if (!pending) return;
    let stop = false;
    const t0 = Date.now();
    const tick = setInterval(() => setSecs(Math.round((Date.now() - t0) / 1000)), 1000);
    const loop = async () => {
      while (!stop) {
        await new Promise((r) => setTimeout(r, 5000));
        if (stop) break;
        try {
          const r = await pollCustomReport(id);
          if (r.pending) continue;
          if (r.error) setError(r.error);
          setPending(false);
          router.refresh();
          break;
        } catch { /* rede instável: tenta de novo */ }
      }
    };
    loop();
    return () => { stop = true; clearInterval(tick); };
  }, [pending, id, router]);
  const start = async () => {
    setBusy(true); setError("");
    try {
      const fd = new FormData();
      fd.set("request_id", id);
      const r = await generateCustomReport({}, fd);
      if (r.error) setError(r.error);
      else setPending(true);
    } catch {
      setError("Não foi possível começar a análise. Verifique a internet e tente de novo.");
    } finally {
      setBusy(false);
    }
  };
  const working = busy || pending;
  return (
    <div className="space-y-2" data-testid="custom-report-box">
      <button type="button" onClick={start} disabled={working} className="inline-flex h-11 items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white shadow-sm disabled:opacity-60" data-testid="custom-report-btn">
        {working ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Sparkles className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />}
        {working ? "Analisando os documentos…" : has ? "Analisar de novo com IA" : "Analisar projeto com IA"}
      </button>
      {pending && (
        <p className="text-xs text-graphite-600" data-testid="custom-report-pending">
          A IA está lendo os documentos{secs ? ` (${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")})` : ""}. Com PDFs grandes pode levar de 2 a 5 minutos. Pode sair desta tela: a análise continua e aparece aqui quando ficar pronta.
        </p>
      )}
      {error && <Alert>{error}</Alert>}
    </div>
  );
}

/** “Gerar link da proposta”: congela a versão e mostra o link (aparece uma vez só). */
export function ProposalShare({ id, sentVersion, canShare, dirty }: { id: string; sentVersion: number; canShare: boolean; dirty: boolean }) {
  const router = useRouter();
  const [state, action, busy] = useActionState<ShareResult, FormData>(async (prev, fd) => {
    const r = fd.get("mode") === "renew" ? await renewProposalLink(prev, fd) : await createCustomShareLink(prev, fd);
    if (r.ok) router.refresh();
    return r;
  }, {});
  const [msgLang, setMsgLang] = useState<"es" | "pt">("es");
  const text = msgLang === "pt" && state.waTextPt ? state.waTextPt : state.waText ?? "";
  const shown = state.link ? (msgLang === "pt" ? `${state.link}?lang=pt` : state.link) : "";
  return (
    <div className="space-y-2.5" data-testid="custom-share-box">
      <div className="flex flex-wrap gap-2">
        <form onSubmit={keepForm(action)}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="mode" value="send" />
          <button disabled={busy || !canShare} className="inline-flex h-11 items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white disabled:opacity-50" data-testid="custom-share">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />}
            {sentVersion ? `Enviar nova versão (v${sentVersion + 1})` : "Gerar link da proposta"}
          </button>
        </form>
        {sentVersion > 0 && (
          <form onSubmit={keepForm(action)}>
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="mode" value="renew" />
            <button disabled={busy} className="inline-flex h-11 items-center gap-2 rounded-xl border border-mist-200 bg-white px-4 text-sm font-semibold" data-testid="custom-renew">
              <Link2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Novo link da v{sentVersion}
            </button>
          </form>
        )}
      </div>
      {!canShare && <p className="text-xs text-graphite-500">Coloque os itens com valores e salve para liberar o link.</p>}
      {sentVersion > 0 && dirty && !state.link && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900" data-testid="custom-dirty">Há mudanças salvas que o cliente ainda não viu. Envie a nova versão para ele receber.</p>}
      {sentVersion > 0 && !dirty && !state.link && <p className="text-xs text-graphite-500">O cliente vê a v{sentVersion}. Gerar novo link cancela o anterior (o conteúdo não muda).</p>}
      {state.error && <Alert>{state.error}</Alert>}
      {state.link && state.waText && (
        <div className="space-y-2 rounded-lg border border-mist-200 bg-mist/40 p-3" data-testid="custom-share-result">
          <p className="text-xs font-medium text-graphite-600">{state.message} Este link aparece só agora. Mande para o cliente:</p>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-graphite-600">O cliente abre em:</span>
            <div className="flex rounded-lg border border-mist-200 bg-white p-0.5 font-semibold" role="group" aria-label="Idioma da mensagem">
              {(["es", "pt"] as const).map((l) => (
                <button key={l} type="button" onClick={() => setMsgLang(l)} aria-pressed={msgLang === l} className={msgLang === l ? "h-7 rounded-md bg-[#0B0414] px-2.5 text-white" : "h-7 rounded-md px-2.5 text-graphite-600"} data-testid={`custom-share-lang-${l}`}>
                  {l === "es" ? "Espanhol" : "Português"}
                </button>
              ))}
            </div>
          </div>
          {msgLang === "pt" && <p className="text-xs text-graphite-500">A tradução do texto fica pronta em 1 a 2 minutos depois do envio.</p>}
          <p className="break-all rounded-md bg-white px-3 py-2 text-xs" data-testid="custom-share-link">{shown}</p>
          <div className="flex flex-wrap gap-2">
            <a href={waLink(text, state.phone ?? undefined, "PY")} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#1F8F4E] px-3.5 text-sm font-medium text-white">
              <MessageCircle className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Enviar por WhatsApp
            </a>
            <CopyText text={shown} label="Copiar link" testId="custom-share-copy" />
          </div>
        </div>
      )}
    </div>
  );
}

/** Agendar retorno de negociação (agenda do vendedor, ou Minha agenda se não houver vendedor). */
export function ProposalFollowUp({ id }: { id: string }) {
  const router = useRouter();
  const [state, action] = useActionState<CustomState, FormData>(async (prev, fd) => {
    const r = await scheduleProposalFollowUp(prev, fd);
    if (r.ok) router.refresh();
    return r;
  }, {});
  return (
    <form onSubmit={keepForm(action)} className="grid gap-2 sm:grid-cols-4" data-testid="custom-followup">
      <input type="hidden" name="id" value={id} />
      <Field label="Dia"><Input type="date" name="date" required data-testid="custom-followup-date" /></Field>
      <Field label="Hora"><Input type="time" name="time" required defaultValue="10:00" data-testid="custom-followup-time" /></Field>
      <Field label="Como">
        <Select name="kind" defaultValue="call"><option value="call">Ligação</option><option value="whatsapp">WhatsApp</option><option value="visit">Visita</option></Select>
      </Field>
      <Field label="Observação" optional="opcional"><Input name="note" maxLength={500} /></Field>
      {state.error && <div className="sm:col-span-4"><Alert>{state.error}</Alert></div>}
      {state.ok && state.message && <div className="sm:col-span-4"><Alert tone="success">{state.message}</Alert></div>}
      <div className="sm:col-span-4">
        <SubmitButton variant="secondary" data-testid="custom-followup-save" pendingLabel="Agendando…"><CalendarClock className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Agendar retorno</SubmitButton>
      </div>
    </form>
  );
}

/** Proposta aprovada → negócio fechado e projeto (tarefa de início na Minha agenda). */
export function ProposalConvert({ id }: { id: string }) {
  const router = useRouter();
  const [state, action] = useActionState<CustomState, FormData>(async (prev, fd) => {
    const r = await convertProposal(prev, fd);
    if (r.ok) router.refresh();
    return r;
  }, {});
  return (
    <form onSubmit={keepForm(action)} className="flex flex-wrap items-end gap-2" data-testid="custom-convert">
      <input type="hidden" name="id" value={id} />
      <Field label="Início do projeto"><Input type="date" name="start" data-testid="custom-convert-start" /></Field>
      <SubmitButton data-testid="custom-convert-btn" pendingLabel="Convertendo…"><Rocket className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Converter em projeto</SubmitButton>
      {state.error && <div className="w-full"><Alert>{state.error}</Alert></div>}
    </form>
  );
}

/** Parâmetros padrão de preço da empresa. */
export function ProposalDefaults({ cost, margin, currency, validDays, payment, canEdit }: { cost: number; margin: number; currency: Currency; validDays: number; payment: string | null; canEdit: boolean }) {
  const router = useRouter();
  const [c, setC] = useState(String(Math.round(cost)));
  const [m, setM] = useState(String(margin));
  const [cur, setCur] = useState<Currency>(currency);
  const [state, action] = useActionState<CustomState, FormData>(async (prev, fd) => {
    const r = await saveProposalDefaults(prev, fd);
    if (r.ok) router.refresh();
    return r;
  }, {});
  const rate = saleHourRate(Number(c) || 0, Number(m) || 0, cur);
  return (
    <form onSubmit={keepForm(action)} className="grid gap-3 sm:grid-cols-4" data-testid="proposal-defaults">
      <Field label="Moeda"><Select name="proposal_currency" value={cur} onChange={(e) => setCur(e.target.value as Currency)} disabled={!canEdit}>{CURRENCIES.map((x) => <option key={x} value={x}>{CURRENCY_LABEL[x]}</option>)}</Select></Field>
      <Field label="Custo da hora"><Input name="proposal_cost_hour" value={dots(c)} onChange={(e) => setC(digits(e.target.value))} inputMode="numeric" disabled={!canEdit} data-testid="defaults-cost" /></Field>
      <Field label="Margem de lucro (%)"><Input name="proposal_margin_pct" value={m} onChange={(e) => setM(e.target.value.replace(/\D/g, "").slice(0, 2))} inputMode="numeric" disabled={!canEdit} data-testid="defaults-margin" /></Field>
      <Field label="Validade (dias)"><Input name="proposal_valid_days" defaultValue={String(validDays)} inputMode="numeric" disabled={!canEdit} /></Field>
      <Field label="Condições de pagamento padrão" className="sm:col-span-4"><textarea name="proposal_payment_terms" rows={2} defaultValue={payment ?? ""} disabled={!canEdit} className={area} placeholder="Ex.: 50% al aprobar y 50% en la entrega." /></Field>
      <p className="text-sm text-graphite-600 sm:col-span-4">Valor da hora de venda: <b className="tabular-nums">{fmtMoney(rate, cur)}</b> (custo ÷ (1 − margem)).</p>
      {state.error && <div className="sm:col-span-4"><Alert>{state.error}</Alert></div>}
      {state.ok && state.message && <div className="sm:col-span-4"><Alert tone="success">{state.message}</Alert></div>}
      {canEdit ? <div className="sm:col-span-4"><SubmitButton variant="secondary" data-testid="defaults-save" pendingLabel="Salvando…">Salvar parâmetros</SubmitButton></div> : <p className="text-xs text-graphite-500 sm:col-span-4">Só administradores mudam os parâmetros.</p>}
    </form>
  );
}

/** Dados do cliente e do pedido (nome, contato, descrição interna, cliente cadastrado, oportunidade). */
export function ProposalDataForm({ id, v, clients, deals }: {
  id: string;
  v: { business_name: string; contact_name: string | null; contact_phone: string | null; description: string; client_id: string | null; deal_id: string | null };
  clients: { id: string; business_name: string }[]; deals: { id: string; business_name: string }[];
}) {
  const router = useRouter();
  const [state, action] = useActionState<CustomState, FormData>(async (prev, fd) => {
    const r = await saveCustomRequest(prev, fd);
    if (r.ok) router.refresh();
    return r;
  }, {});
  return (
    <form onSubmit={keepForm(action)} className="grid gap-3 sm:grid-cols-2" data-testid="custom-data">
      <input type="hidden" name="id" value={id} />
      <Field label="Cliente / empresa" className="sm:col-span-2"><Input name="business_name" required minLength={2} maxLength={160} defaultValue={v.business_name} /></Field>
      <Field label="Contato" optional="opcional"><Input name="contact_name" maxLength={120} defaultValue={v.contact_name ?? ""} /></Field>
      <Field label="WhatsApp / telefone" optional="opcional"><Input name="contact_phone" maxLength={30} defaultValue={v.contact_phone ?? ""} /></Field>
      <Field label="Cliente cadastrado" optional="opcional">
        <Select name="client_id" defaultValue={v.client_id ?? ""}><option value="">— nenhum —</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.business_name}</option>)}</Select>
      </Field>
      <Field label="Oportunidade (negócio)" optional="opcional">
        <Select name="deal_id" defaultValue={v.deal_id ?? ""}><option value="">— nenhuma —</option>{deals.map((c) => <option key={c.id} value={c.id}>{c.business_name}</option>)}</Select>
      </Field>
      <Field label="O que o cliente quer (anotação interna)" className="sm:col-span-2"><textarea name="description" required minLength={5} maxLength={5000} rows={4} defaultValue={v.description} className={area} /></Field>
      {state.error && <div className="sm:col-span-2"><Alert>{state.error}</Alert></div>}
      {state.ok && state.message && <div className="sm:col-span-2"><Alert tone="success">{state.message}</Alert></div>}
      <div className="sm:col-span-2"><SubmitButton variant="secondary" pendingLabel="Salvando…">Salvar dados</SubmitButton></div>
    </form>
  );
}
