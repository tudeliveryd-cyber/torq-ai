"use client";

import { useEffect } from "react";

/**
 * Registra o service worker somente no aplicativo instalado (tela cheia), em produção.
 * Ele só serve para mostrar a página "sem conexão", o que importa no aplicativo instalado.
 * No navegador comum, o registro no meio da navegação causava o erro de montagem #418
 * em parte das sessões novas (B1); por isso o navegador comum não registra.
 */
export function PwaRegister() {
  useEffect(() => {
    // Tela pronta: esconde a tela de carregamento do aplicativo instalado
    requestAnimationFrame(() => document.documentElement.classList.add("torq-ready"));
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    const installed =
      window.matchMedia("(display-mode: standalone)").matches ||
      window.matchMedia("(display-mode: fullscreen)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (!installed) {
      // Quem já tinha o service worker no navegador comum: remove, para não voltar a causar o erro
      navigator.serviceWorker.getRegistrations().then((regs) => regs.forEach((r) => r.unregister())).catch(() => {});
      return;
    }
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
  }, []);
  return null;
}
