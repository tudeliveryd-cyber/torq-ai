import Image from "next/image";
import clsx from "clsx";
import emblema from "@/public/brand/v2/torq-ai-v2-emblema.webp";
import marca from "@/public/brand/v2/torq-ai-v2-marca.webp";
import motos from "@/public/brand/v2/torq-ai-v2-motos.webp";
import carros from "@/public/brand/v2/torq-ai-v2-carros.webp";
import heavy from "@/public/brand/v2/torq-ai-v2-heavy.webp";
import maquinas from "@/public/brand/v2/torq-ai-v2-maquinas.webp";
import motosEs from "@/public/brand/v2/es/torq-ai-v2-motos.webp";
import autosEs from "@/public/brand/v2/es/torq-ai-v2-autos.webp";
import heavyEs from "@/public/brand/v2/es/torq-ai-v2-heavy.webp";
import maquinasEs from "@/public/brand/v2/es/torq-ai-v2-maquinas.webp";

/**
 * Identidade visual v2 ("Inteligência para toda a mecânica"), recortada da arte de referência
 * em brand/fonte/torq-ai-v2-arte-referencia.png. Os logos originais continuam em public/brand/
 * e em components/brand/logo.tsx: para voltar, basta usar <Logo /> no lugar de <LogoV2 />.
 */

/** Esmaece as bordas do recorte para ele se fundir ao fundo escuro. */
const fade = "mix-blend-lighten [mask-image:radial-gradient(ellipse_at_center,#000_55%,transparent_92%)]";

const SIZES = {
  hero: { gap: "gap-3 sm:gap-5", emblem: "w-[170px] sm:w-[220px]", mark: "w-[200px] sm:w-[380px]", es: "(min-width: 640px) 220px, 170px", ms: "(min-width: 640px) 380px, 200px" },
  header: { gap: "gap-2", emblem: "w-[52px]", mark: "w-[112px]", es: "56px", ms: "120px" },
  sidebar: { gap: "gap-2", emblem: "w-[50px]", mark: "w-[118px]", es: "56px", ms: "120px" },
  compact: { gap: "gap-1.5", emblem: "w-[42px]", mark: "w-[92px]", es: "48px", ms: "96px" },
  footer: { gap: "gap-2.5", emblem: "w-[72px]", mark: "w-[150px]", es: "80px", ms: "160px" },
} as const;

/** Marca principal: emblema (moto, carro, caminhão e máquina) + TORQ AI. Funciona sobre fundos escuros. */
export function LogoV2({ className, priority, size = "header" }: { className?: string; priority?: boolean; size?: keyof typeof SIZES }) {
  const z = SIZES[size];
  return (
    <span className={clsx("inline-flex select-none items-center", z.gap, className)} aria-label="TORQ AI" role="img">
      <Image src={emblema} alt="" priority={priority} sizes={z.es} className={clsx("h-auto shrink-0", fade, z.emblem)} draggable={false} />
      <Image src={marca} alt="" priority={priority} sizes={z.ms} className={clsx("h-auto mix-blend-lighten", z.mark)} draggable={false} />
    </span>
  );
}

const SPECIALTY_ART = { motos, carros, caminhoes: heavy, maquinas } as const;
/** Versão em espanhol (faixa "AUTOS" no lugar de "CARROS"). */
const SPECIALTY_ART_ES = { motos: motosEs, carros: autosEs, caminhoes: heavyEs, maquinas: maquinasEs } as const;

/** Emblema de cada especialidade (TORQ AI MOTOS, CARROS, HEAVY e MÁQUINAS). */
export function SpecialtyEmblem({ specialty, label, className, locale = "pt" }: { specialty: keyof typeof SPECIALTY_ART; label: string; className?: string; locale?: "pt" | "es" }) {
  return (
    <Image
      src={(locale === "es" ? SPECIALTY_ART_ES : SPECIALTY_ART)[specialty]}
      alt={label}
      sizes="(min-width: 1024px) 260px, (min-width: 640px) 45vw, 80vw"
      className={clsx("aspect-[360/284] h-auto w-full select-none object-contain", fade, className)}
      draggable={false}
    />
  );
}
