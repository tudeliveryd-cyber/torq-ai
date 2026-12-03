"use client";

import { useEffect } from "react";
import { ArrowLeft } from "lucide-react";

export const ARAUJO_SITE = "https://araujotechsistemas.com";

/**
 * Botão "Volver" e o voltar do navegador/celular levam ao site da Araújo Tech.
 * Ao abrir, guarda uma entrada a mais no histórico; quando o cliente volta, sai para o site.
 */
export function BackToAraujo({ label = "Volver" }: { label?: string } = {}) {
  useEffect(() => {
    if (!(window.history.state && window.history.state.araujoBack)) {
      window.history.pushState({ ...(window.history.state ?? {}), araujoBack: 1 }, "");
    }
    const onPop = () => window.location.replace(ARAUJO_SITE);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  return (
    <a href={ARAUJO_SITE} className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/20 px-3 text-sm text-white/85" data-testid="proposal-back">
      <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> {label}
    </a>
  );
}
