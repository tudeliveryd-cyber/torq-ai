"use client";

import clsx from "clsx";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import {
  BarChart3, Calendar, Check, ChevronLeft, ChevronRight, Clock3, FileText, Globe, MapPin, MessageCircle, Phone, RefreshCw, Search, Store, Tag, Users, Wrench, ExternalLink,
} from "lucide-react";
import type { Deck as DeckT, Icon } from "@/lib/presentations";

const ICONS: Record<Icon, typeof Search> = {
  search: Search, file: FileText, wrench: Wrench, calendar: Calendar, chart: BarChart3, users: Users, map: MapPin, store: Store, globe: Globe, tag: Tag, refresh: RefreshCw, phone: Phone, check: Check, clock: Clock3,
};

/** Apresentação em telas: deslizar com o dedo, setas ou teclado. */
export function Deck({ deck, whatsapp }: { deck: DeckT; whatsapp: string }) {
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
        <p className="text-[12px] tabular-nums text-white/50">{i + 1} / {n}</p>
      </header>
      <div ref={ref} className="flex flex-1 snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" data-testid="deck">
        {deck.slides.map((s, k) => (
          <section key={k} className="flex w-full shrink-0 snap-center flex-col overflow-y-auto px-6 pb-6" data-testid="slide">
            <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-5 py-4">
              {s.logo && <Image src={s.logo} alt={deck.name} width={725} height={220} className="h-auto w-56" priority={k === 0} />}
              {s.eyebrow && <p className="text-[13px] font-semibold uppercase tracking-[0.1em] text-[#B66DF0]">{s.eyebrow}</p>}
              <h1 className="text-balance text-[clamp(26px,7.5vw,40px)] font-semibold leading-[1.1] tracking-tight">{s.title}</h1>
              {s.text && <p className="text-[17px] leading-relaxed text-white/75">{s.text}</p>}
              {s.image && (
                <div className="mx-auto w-[44%] max-w-[200px] overflow-hidden rounded-[22px] border border-white/10">
                  <Image src={s.image} alt="" width={640} height={1247} className="h-auto w-full" />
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
              {s.cta && (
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
        <button type="button" onClick={() => go(i - 1)} disabled={i === 0} aria-label="Anterior" className="grid h-12 w-12 place-items-center rounded-full border border-white/15 disabled:opacity-30">
          <ChevronLeft className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
        </button>
        <div className="flex gap-1.5" aria-hidden="true">
          {deck.slides.map((_, k) => <span key={k} className={clsx("h-1.5 rounded-full transition-all", k === i ? "w-6 bg-[#FFC21A]" : "w-1.5 bg-white/25")} />)}
        </div>
        <button type="button" onClick={() => go(i + 1)} disabled={i === n - 1} aria-label="Siguiente" className="grid h-12 w-12 place-items-center rounded-full bg-white text-[#0B0414] disabled:opacity-30" data-testid="deck-next">
          <ChevronRight className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
        </button>
      </footer>
    </div>
  );
}
