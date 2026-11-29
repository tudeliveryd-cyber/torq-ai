"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

/** Botão para copiar um texto pronto (sem enviar nada). */
export function CopyText({ text, label = "Copiar" }: { text: string; label?: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setOk(true);
          setTimeout(() => setOk(false), 2000);
        } catch {
          setOk(false);
        }
      }}
      className="inline-flex h-10 items-center gap-2 rounded-lg border border-mist-200 bg-white px-3.5 text-sm font-medium hover:border-graphite-500"
    >
      {ok ? <Check className="h-4 w-4 text-brand" strokeWidth={1.75} aria-hidden="true" /> : <Copy className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />}
      {ok ? "Copiado" : label}
    </button>
  );
}
