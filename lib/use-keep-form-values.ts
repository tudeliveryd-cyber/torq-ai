"use client";

import { useEffect, useRef, type FormEvent } from "react";

/**
 * Mantém o que o usuário digitou quando o servidor recusa o formulário.
 * Depois de uma ação de formulário, o React devolve os campos ao valor inicial; em caso de erro
 * isso obrigava a digitar tudo de novo. Aqui os valores enviados são guardados e recolocados.
 * Senhas e arquivos não são recolocados.
 */
export function useKeepFormValues(failed: boolean, stamp: unknown) {
  const ref = useRef<HTMLFormElement>(null);
  const last = useRef<FormData | null>(null);

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    last.current = new FormData(e.currentTarget);
  };

  useEffect(() => {
    const form = ref.current;
    const data = last.current;
    if (!failed || !form || !data) return;
    for (const el of Array.from(form.elements)) {
      if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement)) continue;
      if (!el.name || !data.has(el.name)) continue;
      if (el instanceof HTMLInputElement) {
        if (el.type === "password" || el.type === "file" || el.type === "hidden") continue;
        if (el.type === "checkbox" || el.type === "radio") {
          el.checked = data.getAll(el.name).includes(el.value);
          continue;
        }
      }
      const value = data.get(el.name);
      if (typeof value === "string" && el.value !== value) el.value = value;
    }
    // "stamp" muda a cada resposta do servidor (o objeto de estado), para repetir a recolocação a cada erro
  }, [failed, stamp]);

  return { ref, onSubmit };
}
