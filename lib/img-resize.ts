"use client";

/**
 * Reduz uma foto do celular no próprio navegador e devolve como data URL (JPEG ou PNG),
 * do mesmo jeito que a Central Araújo Tech faz (resizeImg / lgPair).
 */
export async function resizeImage(file: File, max: number, opts: { q?: number; png?: boolean } = {}): Promise<string> {
  const draw = (src: CanvasImageSource, w: number, h: number) => {
    const s = Math.min(1, max / Math.max(w, h));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w * s));
    c.height = Math.max(1, Math.round(h * s));
    const x = c.getContext("2d")!;
    if (!opts.png) { x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); }
    x.imageSmoothingQuality = "high";
    x.drawImage(src, 0, 0, c.width, c.height);
    const u = c.toDataURL(opts.png ? "image/png" : "image/jpeg", opts.q ?? 0.82);
    c.width = c.height = 0;
    return u;
  };
  if (typeof createImageBitmap === "function") {
    try {
      const b = await createImageBitmap(file);
      try { return draw(b, b.width, b.height); } finally { b.close(); }
    } catch { /* cai no <img> abaixo */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const im = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    return draw(im, im.naturalWidth, im.naturalHeight);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Mesma foto em tamanho menor até caber no limite (para subir ao servidor sem estourar). */
export async function fitImage(file: File, max: number, limit: number, q = 0.82): Promise<string> {
  let u = await resizeImage(file, max, { q });
  for (let m = max, qq = q; u.length > limit && m > 300; ) { m = Math.round(m * 0.8); qq = Math.max(0.6, qq - 0.06); u = await resizeImage(file, m, { q: qq }); }
  return u;
}
