"use client";

import { Analytics } from "@vercel/analytics/next";

/** Métricas de visitas sem enviar links secretos (agenda do vendedor, orçamentos, acesso). */
export function SafeAnalytics() {
  return (
    <Analytics
      beforeSend={(event) => {
        try {
          const u = new URL(event.url);
          u.pathname = u.pathname
            .replace(/^\/v\/[^/]+/, "/v/[link]")
            .replace(/^\/p\/([^/]+)\/[^/]+/, "/p/$1/[link]")
            .replace(/^\/orcamento\/[^/]+/, "/orcamento/[link]");
          if (u.pathname.startsWith("/acesso") || u.pathname.startsWith("/presentacion")) u.search = "";
          return { ...event, url: u.toString() };
        } catch {
          return null;
        }
      }}
    />
  );
}
