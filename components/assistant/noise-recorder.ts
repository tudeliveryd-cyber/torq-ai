"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { NOISE_MAX_SECONDS, NOISE_SAMPLE_RATE } from "@/lib/features";

/**
 * Gravação do ruído do veículo em WAV (PCM 16 bits, mono), direto no navegador.
 * Sem cancelamento de eco, supressão de ruído ou ganho automático: o ruído é justamente o que interessa.
 */
type State = "idle" | "recording";

function encodeWav(chunks: Float32Array[], inRate: number, outRate: number): Blob {
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const input = new Float32Array(total);
  let o = 0;
  for (const c of chunks) {
    input.set(c, o);
    o += c.length;
  }
  const ratio = inRate / outRate;
  const length = Math.floor(input.length / ratio);
  const buffer = new ArrayBuffer(44 + length * 2);
  const v = new DataView(buffer);
  const str = (off: number, s: string) => [...s].forEach((ch, i) => v.setUint8(off + i, ch.charCodeAt(0)));
  str(0, "RIFF");
  v.setUint32(4, 36 + length * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, outRate, true);
  v.setUint32(28, outRate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, length * 2, true);
  for (let i = 0; i < length; i++) {
    // média simples do trecho (filtro anti-aliasing básico)
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio)) || start + 1;
    let sum = 0;
    for (let j = start; j < end; j++) sum += input[j];
    const s = Math.max(-1, Math.min(1, sum / Math.max(1, end - start)));
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buffer], { type: "audio/wav" });
}

export function useNoiseRecorder() {
  const [state, setState] = useState<State>("idle");
  const [elapsed, setElapsed] = useState(0);
  const ctx = useRef<AudioContext | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const node = useRef<ScriptProcessorNode | null>(null);
  const chunks = useRef<Float32Array[]>([]);
  const startedAt = useRef(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const done = useRef<((r: { blob: Blob; durationMs: number } | null) => void) | null>(null);

  const teardown = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    node.current?.disconnect();
    node.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    void ctx.current?.close().catch(() => undefined);
    ctx.current = null;
    setState("idle");
    setElapsed(0);
  }, []);

  useEffect(() => () => teardown(), [teardown]);

  const finish = useCallback(
    (keep: boolean) => {
      const c = ctx.current;
      const durationMs = Date.now() - startedAt.current;
      const result = keep && c && chunks.current.length ? { blob: encodeWav(chunks.current, c.sampleRate, NOISE_SAMPLE_RATE), durationMs } : null;
      chunks.current = [];
      teardown();
      done.current?.(result);
      done.current = null;
    },
    [teardown],
  );

  /** Começa a gravar; a promessa termina quando a gravação acaba (parar, cancelar ou limite de tempo). */
  const start = useCallback(async () => {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC || !navigator.mediaDevices?.getUserMedia) throw new Error("mic_unsupported");
    let s: MediaStream;
    try {
      s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch {
      throw new Error("mic_denied");
    }
    const c = new AC();
    await c.resume().catch(() => undefined);
    const source = c.createMediaStreamSource(s);
    const proc = c.createScriptProcessor(4096, 1, 1);
    proc.onaudioprocess = (e) => chunks.current.push(new Float32Array(e.inputBuffer.getChannelData(0)));
    source.connect(proc);
    proc.connect(c.destination);
    ctx.current = c;
    stream.current = s;
    node.current = proc;
    chunks.current = [];
    startedAt.current = Date.now();
    setState("recording");
    timer.current = setInterval(() => {
      const secs = Math.floor((Date.now() - startedAt.current) / 1000);
      setElapsed(secs);
      if (secs >= NOISE_MAX_SECONDS) finish(true);
    }, 250);
    return new Promise<{ blob: Blob; durationMs: number } | null>((resolve) => {
      done.current = resolve;
    });
  }, [finish]);

  return { state, elapsed, start, stop: () => finish(true), cancel: () => finish(false) };
}
