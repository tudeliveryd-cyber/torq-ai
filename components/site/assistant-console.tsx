"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ArrowRight, Car, Paperclip } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Dictionary } from "@/lib/i18n/dictionaries/pt";

export const PENDING_QUERY_KEY = "torq_pending_query";

const examples = {
  pt: ["Código P0301", "Ruído metálico ao frear", "Temperatura subindo no trânsito"],
  es: ["Código P0301", "Ruido metálico al frenar", "Temperatura subiendo en el tráfico"],
};

export function AssistantConsole({ t, locale }: { t: Dictionary["console"]; locale: "pt" | "es" }) {
  const router = useRouter();
  const [vehicle, setVehicle] = useState("");
  const [symptom, setSymptom] = useState("");
  const [error, setError] = useState(false);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!symptom.trim()) {
      setError(true);
      return;
    }
    try {
      localStorage.setItem(
        PENDING_QUERY_KEY,
        JSON.stringify({ vehicle: vehicle.trim(), symptom: symptom.trim(), createdAt: Date.now() }),
      );
    } catch {
      /* armazenamento indisponível: segue sem guardar */
    }
    router.push("/assistente");
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="overflow-hidden rounded-xl border border-white/10 bg-white text-graphite shadow-[0_24px_60px_-20px_rgba(0,0,0,.6)]"
    >
      <div className="flex items-center justify-between border-b border-mist-200 px-5 py-3">
        <span className="eyebrow text-graphite-600">{t.label}</span>
        <span className="flex items-center gap-1.5 font-mono text-[11px] text-graphite-500">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
          online
        </span>
      </div>

      <div className="space-y-4 p-5">
        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-graphite-600">{t.vehicle}</span>
          <span className="flex items-center gap-2.5 rounded-lg border border-mist-200 bg-mist/60 px-3 focus-within:border-brand focus-within:bg-white">
            <Car className="h-4 w-4 shrink-0 text-graphite-500" strokeWidth={1.75} aria-hidden="true" />
            <input
              value={vehicle}
              onChange={(e) => setVehicle(e.target.value)}
              placeholder={t.vehiclePlaceholder}
              maxLength={80}
              className="h-11 w-full bg-transparent text-[15px] outline-none placeholder:text-graphite-500"
            />
          </span>
        </label>

        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-graphite-600">{t.symptom}</span>
          <textarea
            value={symptom}
            onChange={(e) => {
              setSymptom(e.target.value);
              if (error) setError(false);
            }}
            placeholder={t.symptomPlaceholder}
            rows={3}
            maxLength={600}
            aria-invalid={error}
            aria-describedby={error ? "symptom-error" : undefined}
            className="w-full resize-none rounded-lg border border-mist-200 bg-mist/60 px-3 py-2.5 text-[15px] outline-none placeholder:text-graphite-500 focus:border-brand focus:bg-white aria-[invalid=true]:border-red-500"
          />
          {error && (
            <span id="symptom-error" className="mt-1 block text-xs text-red-600">
              {t.required}
            </span>
          )}
        </label>

        <div className="flex flex-wrap gap-2">
          {examples[locale].map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => {
                setSymptom(ex);
                setError(false);
              }}
              className="rounded-md border border-mist-200 px-2.5 py-1 text-xs text-graphite-600 transition-colors hover:border-graphite-500 hover:text-graphite"
            >
              {ex}
            </button>
          ))}
        </div>

        <Button type="submit" size="lg" className="w-full">
          {t.submit}
          <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
        </Button>

        <p className="flex items-start gap-2 text-xs leading-relaxed text-graphite-500">
          <Paperclip className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          {t.hint}
        </p>
      </div>
    </form>
  );
}
