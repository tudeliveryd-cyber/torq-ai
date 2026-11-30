"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { ErrorScreen } from "@/components/error-screen";
import { Button, ButtonLink } from "@/components/ui/button";

/** A tela aberta é de uma versão anterior do sistema (publicação nova no meio do uso). */
function isNewVersion(e: Error) {
  const m = `${e.name} ${e.message}`;
  return /Server Action|Failed to find|ChunkLoadError|Loading chunk|dynamically imported module|Failed to fetch dynamically/i.test(m);
}

/** Erro inesperado numa página (texto em PT e ES: aqui não há acesso ao idioma do servidor). */
export function ErrorBoundaryView({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter();
  const updated = isNewVersion(error);
  useEffect(() => {
    console.error("[TORQ AI] erro na página:", error.digest ?? error.message);
  }, [error]);
  if (updated) {
    return (
      <ErrorScreen
        showLogo={false}
        code="Atualização · Actualización"
        title="O sistema foi atualizado · El sistema fue actualizado"
        text="Esta tela era da versão anterior. Toque em Recarregar para continuar. · Esta pantalla era de la versión anterior. Toque Recargar para continuar."
      >
        <Button type="button" onClick={() => window.location.reload()}>Recarregar · Recargar</Button>
      </ErrorScreen>
    );
  }
  return (
    <ErrorScreen
      showLogo={false}
      code={error.digest ? `Erro · ${error.digest}` : "Erro"}
      title="Algo deu errado · Algo salió mal"
      text={
        error.digest
          ? "Não foi possível carregar esta tela. Tente novamente; se continuar, fale com o suporte informando o código acima. · No fue posible cargar esta pantalla. Intente de nuevo; si continúa, contacte al soporte con el código de arriba."
          : "Não foi possível carregar esta tela. Tente novamente; se continuar, fale com o suporte. · No fue posible cargar esta pantalla. Intente de nuevo; si continúa, contacte al soporte."
      }
    >
      <Button
        type="button"
        onClick={() => {
          router.refresh();
          reset();
        }}
      >
        Tentar novamente · Reintentar
      </Button>
      <ButtonLink href="/contato" variant="secondary">Suporte · Soporte</ButtonLink>
    </ErrorScreen>
  );
}
