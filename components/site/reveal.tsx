"use client";

import { useEffect } from "react";

/**
 * Animação suave ao rolar: elementos com [data-reveal] sobem e aparecem ao entrar na tela.
 * Sem JavaScript, ou com "reduzir movimento" ativado, tudo aparece normalmente (nada fica escondido).
 */
export function RevealOnScroll() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    const root = document.documentElement;
    const els = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]"));
    // Só esconde o que ainda está abaixo da tela; o que já está visível não pisca.
    const below = els.filter((el) => el.getBoundingClientRect().top > window.innerHeight * 0.92);
    below.forEach((el) => el.classList.add("reveal-wait"));
    root.classList.add("reveal-on");
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.remove("reveal-wait");
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
    );
    below.forEach((el) => io.observe(el));
    return () => {
      io.disconnect();
      els.forEach((el) => el.classList.remove("reveal-wait"));
      root.classList.remove("reveal-on");
    };
  }, []);
  return null;
}
