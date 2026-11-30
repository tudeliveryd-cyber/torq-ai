"use client";

import { useState, useTransition } from "react";
import { ImagePlus, ImageUp, Trash2 } from "lucide-react";
import { removeWorkshopLogo, saveWorkshopLogo } from "@/app/actions/workshop";
import { SubmitButton } from "@/components/ui/submit-button";
import { WsForm } from "@/components/workshop/ui";
import type { Dictionary } from "@/lib/i18n/dictionaries/pt";

/** Logo da oficina para os PDFs (somente o responsável). */
export function LogoForm({ t, logo }: { t: Dictionary["app"]["workshop"]; logo: string | null }) {
  const s = t.settings;
  const [preview, setPreview] = useState<string | null>(null);
  const [data, setData] = useState("");
  const [busy, setBusy] = useState(false);
  const [fileName, setFileName] = useState("");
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
        <input type="hidden" name="logo_data" value={data} />
        <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-mist-200 bg-white px-3 py-2.5 text-sm hover:border-graphite-500">
          <ImagePlus className="h-4 w-4 shrink-0 text-graphite-500" strokeWidth={1.75} aria-hidden="true" />
          <span className="font-medium text-graphite">{s.logoChoose}</span>
          {fileName && <span className="min-w-0 flex-1 truncate text-right text-graphite-500">{fileName}</span>}
        <input
          type="file"
          accept="image/png,image/jpeg,image/*"
          data-testid="logo-file"
          className="sr-only"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            setFileName(f?.name ?? "");
            if (!f) { setPreview(null); setData(""); return; }
            setBusy(true);
            try {
              const out = await shrinkLogo(f);
              setPreview(out);
              setData(out);
            } catch {
              setPreview(null);
              setData("");
            } finally {
              setBusy(false);
            }
          }}
        />
        </label>
        <div className="flex flex-wrap gap-2">
          <SubmitButton size="sm" disabled={busy || !data}>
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

/**
 * Reduz a imagem no próprio celular antes de enviar (fotos do iPhone passam de vários MB).
 * Até 600 px no lado maior; PNG quando cabe (mantém fundo transparente), senão JPEG com fundo branco. Limite: 300 KB.
 */
export async function shrinkLogo(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, fail) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = fail;
      i.src = url;
    });
    const LIMIT = 290 * 1024;
    const size = (d: string) => Math.ceil(((d.length - d.indexOf(",") - 1) * 3) / 4);
    for (const max of [600, 420, 300]) {
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(1, Math.round(img.naturalWidth * k));
      const h = Math.max(1, Math.round(img.naturalHeight * k));
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const g = c.getContext("2d")!;
      g.drawImage(img, 0, 0, w, h);
      const png = c.toDataURL("image/png");
      if (size(png) <= LIMIT) return png;
      g.globalCompositeOperation = "destination-over";
      g.fillStyle = "#FFFFFF";
      g.fillRect(0, 0, w, h);
      for (const q of [0.9, 0.8, 0.7]) {
        const jpg = c.toDataURL("image/jpeg", q);
        if (size(jpg) <= LIMIT) return jpg;
      }
    }
    throw new Error("too_big");
  } finally {
    URL.revokeObjectURL(url);
  }
}
