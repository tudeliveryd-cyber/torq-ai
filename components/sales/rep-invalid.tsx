import { Link2Off } from "lucide-react";

/** Link vencido, cancelado ou inválido: não mostra nada da agenda. */
export function RepInvalid({ lang = "es" }: { lang?: "es" | "pt" }) {
  return (
    <div className="mt-10 rounded-2xl border border-mist-200 bg-white p-8 text-center" data-testid="rep-invalid">
      <Link2Off className="mx-auto h-7 w-7 text-graphite-500" strokeWidth={1.75} aria-hidden="true" />
      <h1 className="mt-3 text-[18px] font-semibold">{lang === "pt" ? "Link inválido" : "Enlace no válido"}</h1>
      <p className="mt-1.5 text-[14px] text-graphite-600">{lang === "pt" ? "Este link venceu ou foi cancelado. Peça um novo ao administrador." : "Este enlace venció o fue cancelado. Pida uno nuevo al administrador."}</p>
    </div>
  );
}
