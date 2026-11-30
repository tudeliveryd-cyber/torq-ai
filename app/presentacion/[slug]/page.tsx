import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Deck } from "@/components/presentation/deck";
import { DECKS, WHATSAPP, deckOf } from "@/lib/presentations";

export function generateStaticParams() {
  return DECKS.map((d) => ({ slug: d.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const d = deckOf((await params).slug);
  return d ? { title: `${d.name} · ${d.tagline}`, description: d.slides[0]?.text, robots: { index: false, follow: false } } : {};
}

export default async function Presentation({ params }: { params: Promise<{ slug: string }> }) {
  const d = deckOf((await params).slug);
  if (!d) notFound();
  return (
    <div lang="es">
      <Deck deck={d} whatsapp={WHATSAPP} />
    </div>
  );
}
