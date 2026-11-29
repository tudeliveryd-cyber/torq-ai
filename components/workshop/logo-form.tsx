"use client";

import { useState, useTransition } from "react";
import { ImageUp, Trash2 } from "lucide-react";
import { removeWorkshopLogo, saveWorkshopLogo } from "@/app/actions/workshop";
import { SubmitButton } from "@/components/ui/submit-button";
import { WsForm } from "@/components/workshop/ui";
import type { Dictionary } from "@/lib/i18n/dictionaries/pt";

/** Logo da oficina para os PDFs (somente o responsável). */
export function LogoForm({ t, logo }: { t: Dictionary["app"]["workshop"]; logo: string | null }) {
  const s = t.settings;
  const [preview, setPreview] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const shown = preview ?? logo;
  return (
    <section className="rounded-xl border border-mist-200 bg-white p-5 sm:p-6" data-testid="workshop-logo">
      <h2 className="font-semibold">{s.logo}</h2>
      <p className="mt-1 text-sm text-graphite-600">{s.logoHint}</p>
      <div className="mt-4 flex h-24 items-center justify-center rounded-lg border border-dashed border-mist-200 bg-mist/40 p-3">
        {shown ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shown} alt={s.logo} className="max-h-full max-w-full object-contain" data-testid="workshop-logo-img" />
        ) : (
          <span className="text-sm text-graphite-500">{s.logoNone}</span>
        )}
      </div>
      <WsForm action={saveWorkshopLogo} errors={t.errors} saved={t.saved} className="mt-4 space-y-3">
        <input
          type="file"
          name="logo"
          accept="image/png,image/jpeg"
          required
          className="block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-brand-soft file:px-3 file:py-2 file:text-sm file:font-medium file:text-graphite"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (!f) return setPreview(null);
            const r = new FileReader();
            r.onload = () => setPreview(typeof r.result === "string" ? r.result : null);
            r.readAsDataURL(f);
          }}
        />
        <div className="flex flex-wrap gap-2">
          <SubmitButton size="sm">
            <ImageUp className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            {s.logoUpload}
          </SubmitButton>
          {logo && (
            <button
              type="button"
              disabled={pending}
              onClick={() => start(async () => { await removeWorkshopLogo(); setPreview(null); })}
              className="inline-flex items-center gap-1.5 rounded-lg border border-mist-200 px-3 py-2 text-sm text-graphite-600 hover:text-graphite disabled:opacity-60"
            >
              <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              {s.logoRemove}
            </button>
          )}
        </div>
      </WsForm>
    </section>
  );
}
