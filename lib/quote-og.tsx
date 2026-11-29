import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { loadQuote } from "@/components/quote/public-quote";
import { shopMoney } from "@/lib/workshop";


export const quoteOgSize = { width: 1200, height: 630 };

/** Prévia do link do orçamento no WhatsApp: fundo escuro da marca, oficina, veículo e total. */
export async function renderQuoteOg(token: string | null) {
  const q = await loadQuote(token);
  const shopLogo = q?.workshop.logo && /^data:image\/(png|jpeg);base64,/.test(q.workshop.logo) ? q.workshop.logo : null;
  const pt = q?.workshop.country === "BR";
  const dir = path.join(process.cwd(), "lib", "pdf", "fonts");
  const [archivo, inter, logo] = await Promise.all([
    readFile(path.join(dir, "archivo-latin-700-normal.woff")),
    readFile(path.join(dir, "inter-latin-400-normal.woff")),
    readFile(path.join(process.cwd(), "lib", "pdf", "brand", "torq-ai-v2-logo-og.png")),
  ]);
  const logoSrc = `data:image/png;base64,${logo.toString("base64")}`;
  const vehicle = q ? [q.vehicle.make, q.vehicle.model, q.vehicle.year ?? ""].join(" ").trim() : "";
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "radial-gradient(circle at 100% 100%, #3A0C63 0%, #0B0414 55%)", padding: "64px 84px", color: "#FFFFFF", fontFamily: "Inter" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <img src={logoSrc} width={330} height={100} alt="" />
          <div style={{ display: "flex", fontSize: 26, letterSpacing: 6, color: "rgba(255,255,255,0.7)" }}>
            {(pt ? "ORÇAMENTO" : "PRESUPUESTO") + (q ? ` · OS ${q.number}` : "")}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
            {shopLogo ? (
              <img src={shopLogo} width={120} height={120} alt="" style={{ background: "#FFFFFF", borderRadius: 24, padding: 8, objectFit: "contain" }} />
            ) : (
              <div style={{ display: "flex", width: 120, height: 120, borderRadius: 24, background: "rgba(255,255,255,0.12)", alignItems: "center", justifyContent: "center", fontFamily: "Archivo", fontSize: 64 }}>{q ? q.workshop.name.trim().charAt(0).toUpperCase() : "T"}</div>
            )}
            <div style={{ fontFamily: "Archivo", fontSize: 60, lineHeight: 1.05, maxWidth: 880 }}>{q ? q.workshop.name : "TORQ AI"}</div>
          </div>
          {vehicle && <div style={{ fontSize: 34, color: "rgba(255,255,255,0.75)" }}>{vehicle}</div>}
        </div>
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ fontSize: 26, color: "rgba(255,255,255,0.6)" }}>Total</div>
            <div style={{ fontFamily: "Archivo", fontSize: 72, color: "#FFC21A" }}>{q ? shopMoney(Number(q.total), q.workshop.currency, pt ? "pt" : "es") : ""}</div>
          </div>
          <div style={{ display: "flex", fontSize: 28, color: "#FFFFFF", background: "#7C1FD6", borderRadius: 16, padding: "16px 28px" }}>{pt ? "Ver e aprovar" : "Ver y aprobar"}</div>
        </div>
      </div>
    ),
    {
      ...quoteOgSize,
      fonts: [
        { name: "Archivo", data: archivo, weight: 700, style: "normal" },
        { name: "Inter", data: inter, weight: 400, style: "normal" },
      ],
    },
  );
}
