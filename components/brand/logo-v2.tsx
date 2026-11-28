import Image from "next/image";
import clsx from "clsx";
import emblema from "@/public/brand/v2/torq-ai-v2-emblema.webp";
import marca from "@/public/brand/v2/torq-ai-v2-marca.webp";
import motos from "@/public/brand/v2/torq-ai-v2-motos.webp";
import carros from "@/public/brand/v2/torq-ai-v2-carros.webp";
import heavy from "@/public/brand/v2/torq-ai-v2-heavy.webp";
import maquinas from "@/public/brand/v2/torq-ai-v2-maquinas.webp";

/**
 * Identidade visual v2 ("Inteligência para toda a mecânica"), recortada da arte de referência
 * em brand/fonte/torq-ai-v2-arte-referencia.png. Os logos originais continuam em public/brand/
 * e em components/brand/logo.tsx: para voltar, basta usar <Logo /> no lugar de <LogoV2 />.
 */

/** Esmaece as bordas do recorte para ele se fundir ao fundo escuro. */
const fade = "mix-blend-lighten [mask-image:radial-gradient(ellipse_at_center,#000_55%,transparent_92%)]";

/** Marca principal: emblema (moto, carro, caminhão e máquina) + TORQ AI. */
export function LogoV2({ className, priority, size = "header" }: { className?: string; priority?: boolean; size?: "header" | "hero" }) {
  const hero = size === "hero";
  return (
    <span className={clsx("inline-flex select-none items-center", hero ? "gap-3 sm:gap-5" : "gap-2", className)} aria-label="TORQ AI" role="img">
      <Image
        src={emblema}
        alt=""
        priority={priority}
        sizes={hero ? "(min-width: 640px) 220px, 150px" : "56px"}
        className={clsx("h-auto shrink-0", fade, hero ? "w-[170px] sm:w-[220px]" : "w-[52px]")}
        draggable={false}
      />
      <Image
        src={marca}
        alt=""
        priority={priority}
        sizes={hero ? "(min-width: 640px) 380px, 190px" : "120px"}
        className={clsx("h-auto mix-blend-lighten", hero ? "w-[200px] sm:w-[380px]" : "w-[112px]")}
        draggable={false}
      />
    </span>
  );
}

const SPECIALTY_ART = { motos, carros, caminhoes: heavy, maquinas } as const;

/** Emblema de cada especialidade (TORQ AI MOTOS, CARROS, HEAVY e MÁQUINAS). */
export function SpecialtyEmblem({ specialty, label, className }: { specialty: keyof typeof SPECIALTY_ART; label: string; className?: string }) {
  return (
    <Image
      src={SPECIALTY_ART[specialty]}
      alt={label}
      sizes="(min-width: 1024px) 260px, (min-width: 640px) 45vw, 80vw"
      className={clsx("aspect-[360/284] h-auto w-full select-none object-contain", fade, className)}
      draggable={false}
    />
  );
}
