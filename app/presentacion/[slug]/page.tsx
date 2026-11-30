import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Deck, type PlanRow } from "@/components/presentation/deck";
import { DECKS, WHATSAPP, deckOf } from "@/lib/presentations";
import { getPublicPlans } from "@/lib/plans";
import { getPygRate } from "@/lib/currency";

export const revalidate = 600;

export function generateStaticParams() {
  return DECKS.map((d) => ({ slug: d.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const d = deckOf((await params).slug);
  return d ? { title: `${d.name} · ${d.tagline}`, description: d.slides[0]?.text, robots: { index: false, follow: false } } : {};
}

const ES: Record<string, string> = { motos: "Motos", carros: "Autos", caminhoes: "Camiones", maquinas: "Maquinaria" };

export default async function Presentation({ params }: { params: Promise<{ slug: string }> }) {
  const d = deckOf((await params).slug);
  if (!d) notFound();
  let plans: PlanRow[] | undefined;
  if (d.slides.some((s) => s.kind === "plans")) {
    // Mesmos planos e preços do site (definidos no admin)
    const [all, pyg] = await Promise.all([getPublicPlans(), getPygRate()]);
    plans = all
      .filter((p) => p.public_listed !== false)
      .sort((a, b) => a.price_monthly_usd - b.price_monthly_usd)
      .map((p) => {
        const sp = p.specialties ?? [];
        return {
          name: p.name.replace("CAMINHÕES", "CAMIONES"),
          specialties: sp.length === 4 ? "Todas las especialidades" : sp.map((x) => ES[x] ?? x).join(" + "),
          usd: Number(p.price_monthly_usd),
          gs: pyg ? `Gs. ${(Math.round((Number(p.price_monthly_usd) * pyg.rate) / 1000) * 1000).toLocaleString("es-PY")}` : null,
          diag: p.monthly_queries ?? 0,
          team: p.max_team_members ?? 1,
        };
      });
  }
  return (
    <div lang="es">
      <Deck deck={d} whatsapp={WHATSAPP} plans={plans} />
    </div>
  );
}
