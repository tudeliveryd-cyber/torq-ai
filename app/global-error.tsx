"use client";

/** Último recurso: erro no próprio layout raiz (sem estilos do sistema). */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="pt-BR">
      <body style={{ margin: 0, minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#24093F", color: "#fff", fontFamily: "system-ui, sans-serif", padding: 24 }}>
        <div style={{ maxWidth: 380, textAlign: "center" }}>
          <h1 style={{ fontSize: 22 }}>Algo deu errado · Algo salió mal</h1>
          <p style={{ color: "rgba(255,255,255,.6)", lineHeight: 1.5 }}>Tente novamente em instantes. · Intente de nuevo en unos instantes.</p>
          <button type="button" onClick={reset} style={{ marginTop: 16, height: 44, padding: "0 20px", borderRadius: 8, border: 0, background: "#8A12D6", color: "#fff", fontSize: 15, cursor: "pointer" }}>
            Tentar novamente · Reintentar
          </button>
        </div>
      </body>
    </html>
  );
}
