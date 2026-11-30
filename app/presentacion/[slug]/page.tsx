import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Deck, type PlanRow } from "@/components/presentation/deck";
import { DECKS, WHATSAPP, deckOf, type Lang } from "@/lib/presentations";
import { getPublicPlans } from "@/lib/plans";
import { getPygRate } from "@/lib/currency";


export function generateStaticParams() {
  return DECKS.map((d) => ({ slug: d.slug }));
}

export async function generateMetadata({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ lang?: string }> }): Promise<Metadata> {
  const d = deckOf((await params).slug, (await searchParams).lang === "pt" ? "pt" : "es");
  return d ? { title: `${d.name} · ${d.tagline}`, description: d.slides[0]?.text, robots: { index: false, follow: false }, referrer: "no-referrer" } : {};
}

const SPEC: Record<Lang, Record<string, string>> = {
  es: { motos: "Motos", carros: "Autos", caminhoes: "Camiones", maquinas: "Maquinaria" },
  pt: { motos: "Motos", carros: "Carros", caminhoes: "Caminhões", maquinas: "Máquinas" },
};

export default async function Presentation({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ volver?: string; lang?: string }> }) {
  const sp = await searchParams;
  const lang: Lang = sp.lang === "pt" ? "pt" : "es";
  const d = deckOf((await params).slug, lang);
  // Aberta pelo vendedor: botão para voltar à visita (só caminhos da agenda do vendedor)
  const volver = sp.volver ?? "";
  const back = /^\/v\/[A-Za-z0-9_-]{20,80}(\/[0-9a-f-]{36})?$/i.test(volver) ? volver : undefined;
  if (!d) notFound();
  let plans: PlanRow[] | undefined;
  if (d.slides.some((s) => s.kind === "plans")) {
    // Mesmos planos e preços do site (definidos no admin)
    const [all, pyg] = await Promise.all([getPublicPlans(), getPygRate()]);
    plans = all
      .filter((p) => p.public_listed !== false)
      .sort((a, b) => a.price_monthly_usd - b.price_monthly_usd)
      .map((p) => {
        const spec = p.specialties ?? [];
        return {
          name: lang === "es" ? p.name.replace("CAMINHÕES", "CAMIONES") : p.name,
          specialties: spec.length === 4 ? (lang === "es" ? "Todas las especialidades" : "Todas as especialidades") : spec.map((x) => SPEC[lang][x] ?? x).join(" + "),
          usd: Number(p.price_monthly_usd),
          gs: pyg ? `Gs. ${(Math.round((Number(p.price_monthly_usd) * pyg.rate) / 1000) * 1000).toLocaleString("es-PY")}` : null,
          diag: p.monthly_queries ?? 0,
          team: p.max_team_members ?? 1,
        };
      });
  }
  return (
    <div lang={lang === "pt" ? "pt-BR" : "es"}>
      <Deck deck={d} whatsapp={WHATSAPP} plans={plans} back={back} lang={lang} slug={d.slug} />
    </div>
  );
}
