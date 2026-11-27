"use client";

import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import type { ComponentProps } from "react";
import { Button } from "./button";

export function SubmitButton({
  children,
  pendingLabel,
  ...props
}: ComponentProps<typeof Button> & { pendingLabel?: string }) {
  const { pending } = useFormStatus();
  // Só habilita depois que a página está pronta: um toque durante o carregamento
  // enviaria o formulário sem o tratamento da tela (mensagens e redirecionamento).
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return (
    <Button {...props} type="submit" disabled={!ready || pending || props.disabled} aria-busy={pending}>
      {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {pending && pendingLabel ? pendingLabel : children}
    </Button>
  );
}
