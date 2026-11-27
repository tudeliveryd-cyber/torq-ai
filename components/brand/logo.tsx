import Image from "next/image";
import clsx from "clsx";
import logoClaro from "@/public/brand/torq-ai-logo-fundo-claro.png";
import logoEscuro from "@/public/brand/torq-ai-logo-fundo-escuro.png";
import logo from "@/public/brand/torq-ai-logo.png";
import selo from "@/public/brand/torq-ai-selo.png";
import simbolo from "@/public/brand/torq-ai-simbolo-128.png";

/**
 * Marca oficial do TORQ AI (logotipo enviado pela marca; o desenho não é alterado).
 * Arquivos gerados por scripts/marca/gerar-marca.py a partir de brand/fonte/.
 */

/** Selo completo. `tone` = cor do fundo onde ele aparece. */
export function LogoBadge({
  tone = "light",
  className,
  priority,
  sizes = "160px",
}: {
  tone?: "light" | "dark" | "plain";
  className?: string;
  priority?: boolean;
  sizes?: string;
}) {
  const src = tone === "dark" ? logoEscuro : tone === "light" ? logoClaro : logo;
  return <Image src={src} alt="TORQ AI — Inteligência automotiva" priority={priority} sizes={sizes} className={clsx("h-auto w-full select-none", className)} draggable={false} />;
}

/** Símbolo simplificado (engrenagem + carro, sem texto): avatar do assistente. */
export function LogoMark({ className, label }: { className?: string; label?: string }) {
  return (
    <Image
      src={simbolo}
      alt={label ?? ""}
      aria-hidden={label ? undefined : true}
      sizes="64px"
      className={clsx("h-8 w-8 shrink-0 select-none object-contain", className)}
      draggable={false}
    />
  );
}

/** Logotipo completo + nome escrito, para cabeçalhos e menus. */
export function Logo({ className, tone = "dark", compact }: { className?: string; tone?: "dark" | "light"; compact?: boolean }) {
  return (
    <span className={clsx("inline-flex items-center gap-2.5", tone === "light" ? "text-white" : "text-graphite", className)}>
      <Image src={selo} alt="" aria-hidden sizes="48px" draggable={false} className={clsx("shrink-0 select-none object-contain", compact ? "h-9 w-9" : "h-10 w-10 sm:h-11 sm:w-11")} />
      <span className="font-display text-[19px] font-bold leading-none tracking-[0.06em]">
        TORQ<span className={clsx("ml-1", tone === "light" ? "text-accent" : "text-brand")}>AI</span>
      </span>
    </span>
  );
}
