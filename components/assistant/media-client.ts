"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AUDIO_MAX_SECONDS, IMAGE_JPEG_QUALITY, IMAGE_MAX_BYTES, IMAGE_MAX_DIMENSION } from "@/lib/media/config";

export class MediaError extends Error {
  constructor(public code: "image_decode" | "too_large" | "mic_denied" | "mic_unsupported") {
    super(code);
  }
}

/**
 * Redimensiona e recomprime a foto em JPEG no navegador.
 * Desenhar no canvas descarta os metadados EXIF, inclusive a localização GPS.
 */
export async function compressImage(file: File): Promise<{ bytes: Uint8Array; width: number; height: number; preview: string }> {
  if (file.size > IMAGE_MAX_BYTES * 2.5) throw new MediaError("too_large");
  let bitmap: ImageBitmap | HTMLImageElement;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    bitmap = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new MediaError("image_decode"));
      img.src = URL.createObjectURL(file);
    });
  }
  const w0 = "naturalWidth" in bitmap ? bitmap.naturalWidth : bitmap.width;
  const h0 = "naturalHeight" in bitmap ? bitmap.naturalHeight : bitmap.height;
  if (!w0 || !h0) throw new MediaError("image_decode");
  const scale = Math.min(1, IMAGE_MAX_DIMENSION / Math.max(w0, h0));
  const width = Math.round(w0 * scale);
  const height = Math.round(h0 * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new MediaError("image_decode");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  if ("close" in bitmap) bitmap.close();

  let quality = IMAGE_JPEG_QUALITY;
  let blob: Blob | null = null;
  for (let i = 0; i < 4; i++) {
    blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", quality));
    if (blob && blob.size <= 4 * 1024 * 1024) break;
    quality -= 0.15;
  }
  if (!blob) throw new MediaError("image_decode");
  return { bytes: new Uint8Array(await blob.arrayBuffer()), width, height, preview: URL.createObjectURL(blob) };
}

function pickMime() {
  if (typeof MediaRecorder === "undefined") return null;
  for (const m of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"]) {
    if (MediaRecorder.isTypeSupported?.(m)) return m;
  }
  return "";
}

export type RecorderState = "idle" | "recording";

/** Gravação de voz para o ditado (limite de 2 minutos). */
export function useRecorder(onAutoStop: (blob: Blob, durationMs: number) => void) {
  const [state, setState] = useState<RecorderState>("idle");
  const [elapsed, setElapsed] = useState(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const startedAt = useRef(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const discard = useRef(false);
  const resolver = useRef<((v: { blob: Blob; durationMs: number } | null) => void) | null>(null);

  const cleanup = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    recorder.current?.stream.getTracks().forEach((t) => t.stop());
    recorder.current = null;
    setState("idle");
    setElapsed(0);
  }, []);

  useEffect(() => () => cleanup(), [cleanup]);

  const start = useCallback(async () => {
    const mime = pickMime();
    if (mime === null || !navigator.mediaDevices?.getUserMedia) throw new MediaError("mic_unsupported");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      throw new MediaError("mic_denied");
    }
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    chunks.current = [];
    discard.current = false;
    rec.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
    rec.onstop = () => {
      const durationMs = Date.now() - startedAt.current;
      const blob = new Blob(chunks.current, { type: rec.mimeType || mime || "audio/webm" });
      const result = discard.current || blob.size === 0 ? null : { blob, durationMs };
      cleanup();
      if (resolver.current) {
        resolver.current(result);
        resolver.current = null;
      } else if (result) {
        onAutoStop(result.blob, result.durationMs);
      }
    };
    recorder.current = rec;
    startedAt.current = Date.now();
    rec.start(250);
    setState("recording");
    timer.current = setInterval(() => {
      const secs = Math.floor((Date.now() - startedAt.current) / 1000);
      setElapsed(secs);
      if (secs >= AUDIO_MAX_SECONDS && rec.state === "recording") rec.stop();
    }, 250);
  }, [cleanup, onAutoStop]);

  const stop = useCallback(
    () =>
      new Promise<{ blob: Blob; durationMs: number } | null>((resolve) => {
        if (!recorder.current || recorder.current.state !== "recording") return resolve(null);
        resolver.current = resolve;
        recorder.current.stop();
      }),
    [],
  );

  const cancel = useCallback(() => {
    discard.current = true;
    if (recorder.current?.state === "recording") recorder.current.stop();
    else cleanup();
  }, [cleanup]);

  return { state, elapsed, start, stop, cancel };
}
