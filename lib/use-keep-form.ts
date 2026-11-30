"use client";

import { startTransition, type FormEvent } from "react";

/**
 * Envia o formulário sem o React limpar os campos depois (o padrão do React 19 com `action`).
 * Assim, se aparecer um erro, o que a pessoa digitou continua na tela.
 */
export function keepForm(dispatch: (fd: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => dispatch(fd));
  };
}
