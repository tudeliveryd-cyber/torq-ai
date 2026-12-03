"use client";

import { Download } from "lucide-react";

/** Guardar o presupuesto en PDF (usa a impressão do celular/computador). */
export function PrintProposal() {
  return (
    <button type="button" onClick={() => window.print()} className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-mist-200 bg-white px-3 text-sm font-semibold text-graphite print:hidden" data-testid="proposal-print">
      <Download className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Guardar PDF
    </button>
  );
}
