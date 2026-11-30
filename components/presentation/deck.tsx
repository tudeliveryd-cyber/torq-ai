"use client";

import clsx from "clsx";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import {
  BarChart3, Calendar, Check, X, ArrowLeft, ChevronLeft, ChevronRight, Clock3, FileText, Globe, MapPin, MessageCircle, Phone, RefreshCw, Search, Store, Tag, Users, Wrench, ExternalLink,
} from "lucide-react";
import type { Deck as DeckT, Icon, Lang } from "@/lib/presentations";

const UI = {
  es: { exit: "Salir", finish: "Terminar presentación", price: "Precio por mes, plan mensual.", diag: "diagnósticos/mes", one: "1 persona", upto: (n: number) => `hasta ${n} personas`, prev: "Anterior", next: "Siguiente" },
  pt: { exit: "Sair", finish: "Encerrar apresentação", price: "Preço por mês, plano mensal.", diag: "diagnósticos/mês", one: "1 pessoa", upto: (n: number) => `até ${n} pessoas`, prev: "Anterior", next: "Próxima" },
};

const ICONS: Record<Icon, typeof Search> = {
  search: Search, file: FileText, wrench: Wrench, calendar: Calendar, chart: BarChart3, users: Users, map: MapPin, store: Store, globe: Globe, tag: Tag, refresh: RefreshCw, phone: Phone, check: Check, clock: Clock3,
};

/** Apresentação em telas: deslizar com o dedo, setas ou teclado. */
export interface PlanRow { name: string; specialties: string; usd: number; gs: string | null; diag: number; team: number }

export function Deck({ deck, whatsapp, plans, back, lang = "es", slug }: { deck: DeckT; whatsapp: string; plans?: PlanRow[]; back?: string; lang?: Lang; slug: string }) {
  const u = UI[lang];
  const langHref = (l: Lang) => `/presentacion/${slug}?lang=${l}${back ? `&volver=${encodeURIComponent(back)}` : ""}#s=${i}`;
  const ref = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(0);
  const n = deck.slides.length;
  const go = (k: number) => {
    const el = ref.current;
    if (!el) return;
    const t = Math.max(0, Math.min(n - 1, k));
    el.scrollTo({ left: t * el.clientWidth, behavior: "smooth" });
  };
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Ao trocar o idioma, continua na mesma tela
    const h = /#s=(\d+)/.exec(window.location.hash);
    if (h) {
      el.scrollTo({ left: Math.min(Number(h[1]), n - 1) * el.clientWidth });
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    const on = () => setI(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
    el.addEventListener("scroll", on, { passive: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(Math.round(el.scrollLeft / el.clientWidth) + 1);
      if (e.key === "ArrowLeft") go(Math.round(el.scrollLeft / el.clientWidth) - 1);
    };
    window.addEventListener("keydown", key);
    return () => {
      el.removeEventListener("scroll", on);
      window.removeEventListener("keydown", key);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="fixed inset-0 flex flex-col bg-[#0B0414] text-white">
      <header className="flex h-14 shrink-0 items-center justify-between px-5">
        <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-[#FFC21A]">{deck.name}</p>
        <div className="flex items-center gap-2.5">
          <p className="text-[12px] tabular-nums text-white/50">{i + 1} / {n}</p>
          <div className="flex rounded-full border border-white/20 p-0.5 text-[12px] font-semibold" role="group" aria-label="Idioma">
            {(["es", "pt"] as const).map((l) => (
              <a key={l} href={langHref(l)} aria-current={lang === l ? "true" : undefined} className={clsx("rounded-full px-2.5 py-1", lang === l ? "bg-white text-[#0B0414]" : "text-white/70")} data-testid={`deck-lang-${l}`}>
                {l.toUpperCase()}
              </a>
            ))}
          </div>
          {back && (
            <a href={back} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/20 px-3 text-[13px] font-medium text-white/85" data-testid="deck-exit">
              <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              {u.exit}
            </a>
          )}
        </div>
      </header>
      <div ref={ref} className="flex flex-1 snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" data-testid="deck">
        {deck.slides.map((s, k) => (
          <section key={k} className="flex w-full shrink-0 snap-center flex-col overflow-y-auto px-6 pb-6" data-testid="slide">
            <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-4 py-3">
              {s.logo && <Image src={s.logo} alt={deck.name} width={725} height={220} className="h-auto w-56" priority={k === 0} />}
              {s.eyebrow && <p className="text-[13px] font-semibold uppercase tracking-[0.1em] text-[#B66DF0]">{s.eyebrow}</p>}
              <h1 className="text-balance text-[clamp(24px,7vw,40px)] font-semibold leading-[1.1] tracking-tight">{s.title}</h1>
              {s.text && <p className="text-[17px] leading-relaxed text-white/75">{s.text}</p>}
              {s.image && (
                <div className={clsx("mx-auto w-auto overflow-hidden", s.points ? "h-[28vh] max-h-[300px]" : "h-[40vh] max-h-[420px]", " rounded-[20px] border border-white/15 bg-white shadow-[0_0_0_6px_rgba(255,255,255,0.04)]")}>
                  <Image src={s.image} alt="" width={720} height={1300} className="h-full w-auto max-w-none object-cover object-top" />
                </div>
              )}
              {s.images && (
                <div className="grid grid-cols-2 gap-3">
                  {s.images.map((src) => (
                    <div key={src} className="h-[34vh] max-h-[360px] overflow-hidden rounded-[16px] border border-white/15 bg-white">
                      <Image src={src} alt="" width={720} height={1300} className="h-auto w-full" />
                    </div>
                  ))}
                </div>
              )}
              {s.badges && (
                <div className="grid grid-cols-2 gap-3">
                  {s.badges.map((b) => (
                    <div key={b.src} className="flex flex-col items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.04] p-3">
                      <Image src={b.src} alt={b.label} width={300} height={300} className="h-20 w-auto object-contain" />
                      <span className="text-center text-[13px] font-medium text-white/85">{b.label}</span>
                    </div>
                  ))}
                </div>
              )}
              {s.chips && (
                <div className="flex flex-wrap gap-2">
                  {s.chips.map((c) => <span key={c} className="rounded-full border border-white/15 bg-white/[0.05] px-3.5 py-2 text-[14px] text-white/90">{c}</span>)}
                </div>
              )}
              {s.cards && (
                <div className="space-y-3" data-testid="deck-cards">
                  {s.cards.map((c) => (
                    <div key={c.title} className={clsx("rounded-2xl border p-4", c.highlight ? "border-[#FFC21A]/70 bg-[#FFC21A]/[0.06]" : "border-white/10 bg-white/[0.04]")}>
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                        <p className="text-[17px] font-semibold">{c.title}</p>
                        {c.price && <p className="text-[16px] font-semibold text-[#FFC21A]">{c.price}</p>}
                      </div>
                      {c.note && <p className="mt-0.5 text-right text-[12px] text-white/55">{c.note}</p>}
                      <ul className="mt-2.5 space-y-1.5">
                        {c.items.map((it) => (
                          <li key={it} className="flex items-start gap-2 text-[14px] leading-snug text-white/85">
                            <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#FFC21A]" strokeWidth={2} aria-hidden="true" />
                            {it}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
              {s.faq && (
                <dl className="space-y-2.5">
                  {s.faq.map((f) => (
                    <div key={f.q} className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                      <dt className="text-[15px] font-semibold">{f.q}</dt>
                      <dd className="mt-1 text-[14px] leading-snug text-white/75">{f.a}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {s.kind === "plans" && plans && (
                <div className="space-y-2" data-testid="deck-plans">
                  {plans.map((p) => (
                    <div key={p.name} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5">
                      <div className="min-w-0">
                        <p className="text-[15px] font-semibold">{p.name}</p>
                        <p className="text-[12px] text-white/60">{p.specialties}{p.diag ? ` · ${p.diag} ${u.diag}` : ""} · {p.team === 1 ? u.one : u.upto(p.team)}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-[17px] font-semibold text-[#FFC21A]">US$ {p.usd}</p>
                        {p.gs && <p className="text-[11px] text-white/50">≈ {p.gs}</p>}
                      </div>
                    </div>
                  ))}
                  <p className="text-[12px] text-white/50">{u.price}</p>
                </div>
              )}
              {s.points && (
                <ul className="space-y-3">
                  {s.points.map((p, j) => {
                    const I = ICONS[p.icon];
                    return (
                      <li key={j} className="flex items-start gap-3.5 rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                        <I className="mt-0.5 h-5 w-5 shrink-0 text-[#FFC21A]" strokeWidth={1.75} aria-hidden="true" />
                        <span className="text-[16px] leading-snug text-white/90">{p.text}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
              {s.cta && back && (
                <div className="space-y-3 pt-2">
                  <a href={back} className="flex min-h-[56px] items-center justify-center gap-2 rounded-2xl bg-white text-[17px] font-semibold text-[#0B0414]" data-testid="deck-finish">
                    <ArrowLeft className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                    {u.finish}
                  </a>
                  {s.cta.link && (
                    <a href={s.cta.link.href} target="_blank" rel="noopener noreferrer" className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-white/15 text-[16px] font-medium text-white/90">
                      <ExternalLink className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      {s.cta.link.label}
                    </a>
                  )}
                </div>
              )}
              {s.cta && !back && (
                <div className="space-y-3 pt-2">
                  <a href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(s.cta.message)}`} target="_blank" rel="noopener noreferrer" className="flex min-h-[56px] items-center justify-center gap-2 rounded-2xl bg-[#1F8F4E] text-[17px] font-semibold text-white" data-testid="deck-cta">
                    <MessageCircle className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                    {s.cta.label}
                  </a>
                  {s.cta.link && (
                    <a href={s.cta.link.href} target="_blank" rel="noopener noreferrer" className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-white/15 text-[16px] font-medium text-white/90">
                      <ExternalLink className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      {s.cta.link.label}
                    </a>
                  )}
                </div>
              )}
            </div>
          </section>
        ))}
      </div>
      <footer className="flex h-20 shrink-0 items-center justify-between gap-4 px-5 pb-[env(safe-area-inset-bottom)]">
        <button type="button" onClick={() => go(i - 1)} disabled={i === 0} aria-label={u.prev} className="grid h-12 w-12 place-items-center rounded-full border border-white/15 disabled:opacity-30">
          <ChevronLeft className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
        </button>
        <div className="flex gap-1.5" aria-hidden="true">
          {deck.slides.map((_, k) => <span key={k} className={clsx("h-1.5 rounded-full transition-all", k === i ? "w-6 bg-[#FFC21A]" : "w-1.5 bg-white/25")} />)}
        </div>
        <button type="button" onClick={() => go(i + 1)} disabled={i === n - 1} aria-label={u.next} className="grid h-12 w-12 place-items-center rounded-full bg-white text-[#0B0414] disabled:opacity-30" data-testid="deck-next">
          <ChevronRight className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
        </button>
      </footer>
    </div>
  );
}
