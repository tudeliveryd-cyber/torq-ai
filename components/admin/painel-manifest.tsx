"use client";
import { useEffect } from "react";

// O manifest do TORQ AI é global; no painel trocamos pelo da Araújo Tech,
// para "Adicionar à Tela de Início" abrir o painel com nome e ícone próprios.
const PAINEL = "/icons/araujo/manifest.webmanifest";

export function PainelManifest() {
  useEffect(() => {
    const links = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="manifest"]'));
    const prev = links.map((l) => l.getAttribute("href"));
    if (links.length) links.forEach((l) => l.setAttribute("href", PAINEL));
    else { const l = document.createElement("link"); l.rel = "manifest"; l.href = PAINEL; document.head.appendChild(l); }
    return () => links.forEach((l, i) => prev[i] && l.setAttribute("href", prev[i]!));
  }, []);
  return null;
}
