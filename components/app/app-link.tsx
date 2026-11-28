import NextLink from "next/link";
import type { ComponentProps } from "react";

/**
 * Link das telas internas sem pré-carregamento automático (M11).
 * Cada link visível pré-carregado custava uma consulta ao serviço de login no servidor
 * (11 por tela na área da oficina). A tela abre ao tocar, normalmente.
 */
export default function Link({ prefetch = false, ...props }: ComponentProps<typeof NextLink>) {
  return <NextLink prefetch={prefetch} {...props} />;
}
