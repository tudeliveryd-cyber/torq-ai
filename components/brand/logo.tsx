import Image from "next/image";
import clsx from "clsx";
import logoClaro from "@/public/brand/torq-ai-logo-fundo-claro.png";
import logoEscuro from "@/public/brand/torq-ai-logo-fundo-escuro.png";
import logo from "@/public/brand/torq-ai-logo.png";
import horizontal from "@/public/brand/torq-ai-logo-horizontal.png";
import horizontalHeavy from "@/public/brand/torq-ai-heavy-horizontal.png";
import simbolo from "@/public/brand/torq-ai-simbolo-128.png";
import simboloOficial from "@/public/brand/torq-ai-simbolo-oficial.png";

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

/** Símbolo oficial (engrenagem, carro e arco amarelo) recortado do logotipo horizontal, para fundos escuros. */
export function LogoSymbol({ className }: { className?: string }) {
  return (
    <Image
      src={simboloOficial}
      alt="TORQ AI"
      sizes="96px"
      draggable={false}
      className={clsx("block h-14 w-auto shrink-0 select-none", className)}
    />
  );
}

/**
 * Logotipo horizontal oficial (engrenagem + carro, TORQ AI e "Inteligência automotiva"),
 * com fundo transparente, para cabeçalhos escuros. A largura acompanha a altura,
 * sem esticar nem cortar o desenho.
 */
const LOGO_SIZES = {
  header: "h-10 sm:h-12 lg:h-[52px]", // cabeçalho do site
  compact: "h-10 sm:h-11", // cabeçalho móvel do painel
  sidebar: "h-12", // barra lateral do painel do cliente
  sidebarAdmin: "h-10", // barra lateral do admin (divide espaço com o selo Admin)
} as const;

export function Logo({
  className,
  compact,
  size,
  heavy,
  priority = true,
}: {
  className?: string;
  tone?: "dark" | "light";
  compact?: boolean;
  size?: keyof typeof LOGO_SIZES;
  /** Versão TORQ AI HEAVY (contas e plano de pesados). */
  heavy?: boolean;
  priority?: boolean;
}) {
  return (
    <Image
      src={heavy ? horizontalHeavy : horizontal}
      alt={heavy ? "TORQ AI HEAVY — Linha pesada, diesel e máquinas" : "TORQ AI — Inteligência automotiva"}
      priority={priority}
      sizes="(min-width: 1024px) 200px, 160px"
      draggable={false}
      className={clsx(
        "block w-auto max-w-none shrink-0 select-none",
        LOGO_SIZES[size ?? (compact ? "compact" : "header")],
        className,
      )}
    />
  );
}
