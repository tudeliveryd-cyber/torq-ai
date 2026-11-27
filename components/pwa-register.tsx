"use client";

import { useEffect } from "react";

/** Registra o service worker (somente em produção e com HTTPS/localhost). */
export function PwaRegister() {
  useEffect(() => {
    // Tela pronta: esconde a tela de carregamento do aplicativo instalado
    requestAnimationFrame(() => document.documentElement.classList.add("torq-ready"));
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
  }, []);
  return null;
}
