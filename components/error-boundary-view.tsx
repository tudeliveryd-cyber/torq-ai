"use client";

import { useEffect } from "react";
import { ErrorScreen } from "@/components/error-screen";
import { Button, ButtonLink } from "@/components/ui/button";

/** Erro inesperado numa página (texto em PT e ES: aqui não há acesso ao idioma do servidor). */
export function ErrorBoundaryView({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[TORQ AI] erro na página:", error.digest ?? error.message);
  }, [error]);
  return (
    <ErrorScreen
      showLogo={false}
      code={error.digest ? `Erro · ${error.digest}` : "Erro"}
      title="Algo deu errado · Algo salió mal"
      text="Não foi possível carregar esta tela. Tente novamente; se continuar, fale com o suporte informando o código acima. · No fue posible cargar esta pantalla. Intente de nuevo; si continúa, contacte al soporte con el código de arriba."
    >
      <Button type="button" onClick={reset}>Tentar novamente · Reintentar</Button>
      <ButtonLink href="/contato" variant="secondary">Suporte · Soporte</ButtonLink>
    </ErrorScreen>
  );
}
