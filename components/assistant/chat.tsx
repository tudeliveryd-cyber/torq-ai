"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import clsx from "clsx";
import { ArrowUp, AudioWaveform, Car, Check, ClipboardList, FileDown, History, Loader2, Lock, Mic, Paperclip, Pencil, Plus, Share, Square, Trash2, X } from "lucide-react";
import { LogoMark } from "@/components/brand/logo";
import { Alert } from "@/components/ui/field";
import { ConfirmDelete } from "@/components/app/confirm-delete";
import { PENDING_QUERY_KEY } from "@/components/site/assistant-console";
import { deleteConversation, renameConversation } from "@/app/actions/conversations";
import { useOpenHistory } from "./assistant-frame";
import { DiagnosisDrawer, statusTone, type DiagnosisState } from "./diagnosis-panel";
import { compressImage, MediaError, useRecorder } from "./media-client";
import { useNoiseRecorder } from "./noise-recorder";
import { NOISE_MAX_SECONDS, NOISE_MIN_SECONDS, noiseAnalysisEnabled } from "@/lib/features";
import { confirmImageUpload, deleteAttachment, prepareImageUpload } from "@/app/actions/attachments";
import { createClient } from "@/lib/supabase/client";
import { ATTACHMENTS_BUCKET, MAX_IMAGES_PER_MESSAGE } from "@/lib/media/config";
import type { Diagnosis } from "@/lib/ai/diagnosis-types";
import type { Locale } from "@/lib/i18n/config";
import { fmt } from "@/lib/i18n/format";
import type { Dictionary } from "@/lib/i18n/dictionaries/pt";

type ErrorCode = keyof Dictionary["app"]["assistant"]["errors"];

export interface MessageAttachment {
  id: string;
  kind: "image" | "audio";
  url: string | null;
  durationMs?: number | null;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  attachments?: MessageAttachment[];
}

interface Pending {
  localId: string;
  id?: string;
  kind: "image" | "audio";
  preview?: string;
  durationMs?: number;
  status: "uploading" | "ready";
}

const clock = (secs: number) => `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;

interface VehicleOption {
  id: string;
  label: string;
}

const MAX_CHARS = 4000;

export function Chat({
  t,
  dt,
  locale,
  initialDiagnosis,
  initialDiagnosisAt,
  diagnosisStale,
  hasGarageVehicle,
  common,
  conversation,
  initialMessages,
  vehicles,
  vehicleLabel,
  preselectedVehicleId,
  remaining,
  limit = null,
  perDiagnosis = false,
  allowMedia,
  allowReports,
}: {
  allowMedia: boolean;
  allowReports: boolean;
  t: Dictionary["app"]["assistant"];
  dt: Dictionary["app"]["diagnosis"];
  locale: Locale;
  initialDiagnosis: Diagnosis | null;
  initialDiagnosisAt: string | null;
  diagnosisStale: boolean;
  hasGarageVehicle: boolean;
  common: Dictionary["app"]["common"];
  conversation: { id: string; title: string } | null;
  initialMessages: ChatMessage[];
  vehicles: VehicleOption[];
  vehicleLabel: string | null;
  preselectedVehicleId: string | null;
  remaining: number | null;
  /** Cota do mês (null = sem cota fixa): alertas em 80% e 100%. */
  limit?: number | null;
  /** Plano que conta por diagnóstico (acompanhamento grátis). */
  perDiagnosis?: boolean;
}) {
  const router = useRouter();
  const openHistory = useOpenHistory();
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [input, setInput] = useState("");
  const [vehicleId, setVehicleId] = useState<string>(preselectedVehicleId ?? "");
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<ErrorCode | null>(null);
  const [notice, setNotice] = useState(false);
  const [left, setLeft] = useState(remaining);
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [title, setTitle] = useState(conversation?.title ?? "");
  const abortRef = useRef<AbortController | null>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [transcribing, setTranscribing] = useState(false);
  const [noiseBusy, setNoiseBusy] = useState(false);
  const noise = useNoiseRecorder();
  const noiseOn = noiseAnalysisEnabled();
  const [viewer, setViewer] = useState<string | null>(null);
  const [planNotice, setPlanNotice] = useState(false);
  const [reportState, setReportState] = useState<"idle" | "loading" | "error">("idle");
  // PDF pronto: no iPhone o download automático depois de uma espera costuma ser ignorado pelo Safari,
  // então o arquivo fica disponível em botões que a pessoa toca (abrir e compartilhar/salvar).
  const [reportFile, setReportFile] = useState<{ url: string; name: string; file: File } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const conversationId = useRef<string | null>(conversation?.id ?? null);
  const [diagnosis, setDiagnosis] = useState<Diagnosis | null>(initialDiagnosis);
  const [diagnosisAt, setDiagnosisAt] = useState<string | null>(initialDiagnosisAt);
  const latestDiagnosisAt = useRef<string | null>(initialDiagnosisAt);
  const [diagState, setDiagState] = useState<DiagnosisState>("idle");
  const [drawer, setDrawer] = useState(false);

  const refreshDiagnosis = useCallback(async () => {
    const id = conversationId.current;
    if (!id) return;
    setDiagState("loading");
    try {
      const res = await fetch("/api/assistant/diagnosis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId: id }),
      });
      if (!res.ok) {
        // Lê o corpo para liberar a conexão. 400 e 402 significam que não há ficha a gerar
        // (nenhuma resposta nova, ou conta sem plano): não é uma falha para mostrar ao usuário.
        await res.text().catch(() => "");
        setDiagState(res.status === 400 || res.status === 402 ? "idle" : "error");
        return;
      }
      const data = (await res.json()) as { diagnosis: Diagnosis | null; updatedAt: string | null };
      // diagnosis nulo: nenhuma resposta nova desde a última ficha (mantém a que está na tela).
      // Duas atualizações podem se cruzar: vale sempre a ficha mais recente.
      if (data.diagnosis && data.updatedAt && (!latestDiagnosisAt.current || new Date(data.updatedAt) >= new Date(latestDiagnosisAt.current))) {
        latestDiagnosisAt.current = data.updatedAt;
        setDiagnosis(data.diagnosis);
        setDiagnosisAt(data.updatedAt);
      }
      setDiagState("idle");
    } catch {
      setDiagState("error");
    }
  }, []);

  // Conversa aberta com mensagens mais novas que o diagnóstico salvo: atualiza.
  useEffect(() => {
    if (conversation && diagnosisStale) void refreshDiagnosis();
  }, [conversation, diagnosisStale, refreshDiagnosis]);

  // Descrição digitada na página inicial antes do login
  useEffect(() => {
    if (conversation) return;
    try {
      const raw = localStorage.getItem(PENDING_QUERY_KEY);
      if (!raw) return;
      localStorage.removeItem(PENDING_QUERY_KEY);
      const data = JSON.parse(raw) as { vehicle?: string; symptom?: string };
      if (data.symptom) {
        setInput(data.vehicle ? `${data.vehicle}\n${data.symptom}` : data.symptom);
        setNotice(true);
      }
    } catch {
      /* ignora */
    }
  }, [conversation]);

  useEffect(() => {
    // Na conversa vazia mantém o topo (título e escolha do veículo) visível no celular
    if (messages.length === 0) return;
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  // Ajusta a altura do campo de texto ao conteúdo
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [input]);

  // ---------- Fotos ----------
  async function addImages(files: FileList | null) {
    if (!files?.length) return;
    setError(null);
    const images = pending.filter((p) => p.kind === "image").length;
    const room = MAX_IMAGES_PER_MESSAGE - images;
    if (room <= 0) {
      setError("too_many_images");
      return;
    }
    const list = Array.from(files).slice(0, room);
    if (files.length > room) setError("too_many_images");
    const supabase = createClient();

    await Promise.all(
      list.map(async (file) => {
        const localId = `p-${Math.random().toString(36).slice(2)}`;
        try {
          const img = await compressImage(file);
          setPending((p) => [...p, { localId, kind: "image", preview: img.preview, status: "uploading" }]);
          const prep = await prepareImageUpload({ size: img.bytes.length, width: img.width, height: img.height });
          if ("error" in prep) throw new Error(prep.error);
          const { error: upErr } = await supabase.storage
            .from(ATTACHMENTS_BUCKET)
            .upload(prep.path, img.bytes, { contentType: "image/jpeg", upsert: false });
          if (upErr) {
            await deleteAttachment(prep.id);
            throw new Error("upload_failed");
          }
          const done = await confirmImageUpload(prep.id);
          if ("error" in done) throw new Error(done.error);
          setPending((p) => p.map((x) => (x.localId === localId ? { ...x, id: prep.id, status: "ready" } : x)));
        } catch (err) {
          setPending((p) => p.filter((x) => x.localId !== localId));
          const code = err instanceof MediaError ? err.code : (err as Error).message;
          setError(code in t.errors ? (code as ErrorCode) : "upload_failed");
        }
      }),
    );
  }

  async function removePending(item: Pending) {
    setPending((p) => p.filter((x) => x.localId !== item.localId));
    if (item.id) await deleteAttachment(item.id);
  }

  // ---------- Ditado por voz ----------
  const transcribe = useCallback(
    async (blob: Blob, durationMs: number) => {
      setTranscribing(true);
      setError(null);
      try {
        const form = new FormData();
        form.append("audio", blob, "ditado");
        form.append("durationMs", String(durationMs));
        const res = await fetch("/api/transcribe", { method: "POST", body: form });
        const data = (await res.json().catch(() => ({}))) as { text?: string; attachment?: { id: string; durationMs: number } | null; error?: string };
        if (!res.ok || !data.text) {
          const code = data.error ?? "generic";
          setError(code === "too_long" ? "too_large" : code in t.errors ? (code as ErrorCode) : "generic");
          return;
        }
        setInput((v) => (v.trim() ? `${v.trimEnd()} ${data.text}` : data.text!));
        if (data.attachment) {
          setPending((p) => [
            ...p,
            { localId: `a-${data.attachment!.id}`, id: data.attachment!.id, kind: "audio", durationMs: data.attachment!.durationMs, status: "ready" },
          ]);
        }
        inputRef.current?.focus();
      } catch {
        setError("network");
      } finally {
        setTranscribing(false);
      }
    },
    [t.errors],
  );
  const recorder = useRecorder(transcribe);

  async function toggleRecording() {
    if (!allowMedia) {
      setPlanNotice(true);
      return;
    }
    if (recorder.state === "recording") {
      const result = await recorder.stop();
      if (result) await transcribe(result.blob, result.durationMs);
      return;
    }
    setError(null);
    try {
      await recorder.start();
    } catch (err) {
      setError(err instanceof MediaError ? err.code : "mic_unsupported");
    }
  }

  // ---------- Ruído do veículo (recurso em teste) ----------
  async function recordNoise() {
    if (!allowMedia) {
      setPlanNotice(true);
      return;
    }
    setError(null);
    let rec: { blob: Blob; durationMs: number } | null;
    try {
      rec = await noise.start();
    } catch (err) {
      setError(err instanceof Error && err.message === "mic_denied" ? "mic_denied" : "mic_unsupported");
      return;
    }
    if (!rec) return;
    if (rec.durationMs < NOISE_MIN_SECONDS * 1000) {
      setError("too_short");
      return;
    }
    setNoiseBusy(true);
    try {
      const form = new FormData();
      form.append("audio", rec.blob, "ruido.wav");
      form.append("durationMs", String(rec.durationMs));
      form.append("context", input.slice(0, 600));
      const res = await fetch("/api/noise", { method: "POST", body: form });
      const data = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
      if (!res.ok || !data.text) {
        const code = data.error ?? "generic";
        setError(code in t.errors ? (code as ErrorCode) : "generic");
        return;
      }
      const secs = Math.round(rec.durationMs / 1000);
      setInput((v) => `${v.trim() ? `${v.trimEnd()}\n\n` : ""}[${t.noise.label} · ${secs} s]\n${data.text}`);
      inputRef.current?.focus();
    } catch {
      setError("network");
    } finally {
      setNoiseBusy(false);
    }
  }

  // ---------- Relatório PDF ----------
  async function downloadReport() {
    const id = conversationId.current;
    if (!id) return;
    setReportState("loading");
    try {
      const res = await fetch(`/api/reports/${id}`);
      if (!res.ok) {
        await res.text().catch(() => "");
        throw new Error(String(res.status));
      }
      const blob = await res.blob();
      const name = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? "relatorio-torq-ai.pdf";
      const url = URL.createObjectURL(blob);
      if (reportFile) URL.revokeObjectURL(reportFile.url);
      setReportFile({ url, name, file: new File([blob], name, { type: "application/pdf" }) });
      // Computador: baixa direto. Celular (toque): mostra os botões para abrir ou salvar.
      if (!window.matchMedia("(pointer: coarse)").matches) {
        const a = document.createElement("a");
        a.href = url;
        a.download = name;
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
      setReportState("idle");
    } catch {
      setReportState("error");
    }
  }

  async function shareReport() {
    if (!reportFile) return;
    const data = { files: [reportFile.file], title: reportFile.name };
    try {
      if (navigator.canShare?.(data)) await navigator.share(data);
      else window.open(reportFile.url, "_blank");
    } catch {
      // compartilhamento cancelado pela pessoa: nada a fazer
    }
  }

  const send = useCallback(
    async (text: string) => {
      const message = text.trim();
      const ready = pending.filter((p) => p.status === "ready" && p.id);
      const hasImages = ready.some((p) => p.kind === "image");
      if ((!message && !hasImages) || streaming) return;
      if (pending.some((p) => p.status === "uploading") || transcribing) return;
      if (message.length > MAX_CHARS) {
        setError("too_long");
        return;
      }
      setError(null);
      setNotice(false);
      setInput("");
      setStreaming(true);

      const sentPending = ready;
      setPending((p) => p.filter((x) => !sentPending.includes(x)));
      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: "user",
        content: message,
        attachments: sentPending.map((p) => ({ id: p.id!, kind: p.kind, url: p.preview ?? null, durationMs: p.durationMs })),
      };
      const botId = `a-${Date.now()}`;
      setMessages((m) => [...m, userMsg, { id: botId, role: "assistant", content: "" }]);

      const controller = new AbortController();
      abortRef.current = controller;
      let received = "";
      let aborted = false;
      let createdId: string | null = null;
      let counted = true;

      const undo = (code: ErrorCode) => {
        setMessages((m) => m.filter((x) => x.id !== userMsg.id && x.id !== botId));
        setInput(message);
        setPending((p) => [...sentPending, ...p]);
        setError(code);
      };

      try {
        const res = await fetch("/api/assistant", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            conversationId: conversationId.current,
            vehicleId: conversationId.current ? null : vehicleId || null,
            message,
            attachmentIds: sentPending.map((p) => p.id),
          }),
          signal: controller.signal,
        });

        if (!res.ok || !res.body) {
          const data = (await res.json().catch(() => ({}))) as { error?: ErrorCode };
          undo(data.error && data.error in t.errors ? data.error : "generic");
          if (data.error === "unauthorized") router.push(`/entrar?next=/assistente`);
          return;
        }

        if (res.headers.get("X-Conversation-Created") === "1") createdId = res.headers.get("X-Conversation-Id");
        counted = res.headers.get("X-Usage-Counted") !== "0";

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          received += decoder.decode(value, { stream: true });
          const snapshot = received;
          setMessages((m) => m.map((x) => (x.id === botId ? { ...x, content: snapshot } : x)));
        }
      } catch (err) {
        aborted = err instanceof DOMException && err.name === "AbortError";
        if (!aborted) {
          if (!received) {
            undo("network");
            return;
          }
        }
      } finally {
        setStreaming(false);
        abortRef.current = null;
      }

      if (!received.trim()) {
        // Interrompido antes de qualquer texto, ou falha do serviço: o servidor desfez a gravação.
        if (aborted) {
          setMessages((m) => m.filter((x) => x.id !== userMsg.id && x.id !== botId));
          setInput(message);
          setPending((p) => [...sentPending, ...p]);
        } else {
          undo("upstream_error");
        }
        return;
      }

      if (counted) setLeft((n) => (n === null ? null : Math.max(0, n - 1)));
      if (createdId) {
        conversationId.current = createdId;
        router.replace(`/assistente/${createdId}`);
      } else {
        void refreshDiagnosis();
      }
      router.refresh();
    },
    [streaming, vehicleId, router, t.errors, refreshDiagnosis, pending, transcribing],
  );

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void send(input);
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) {
      e.preventDefault();
      void send(input);
    }
  }

  async function saveTitle() {
    if (!conversation || !title.trim()) return;
    const res = await renameConversation(conversation.id, title);
    if (res.ok) {
      setEditing(false);
      router.refresh();
    }
  }

  const empty = messages.length === 0;

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Cabeçalho */}
      <div className="flex min-h-14 items-center gap-3 border-b border-mist-200 bg-white px-4 py-2 lg:h-16 lg:px-6">
        <button type="button" onClick={openHistory} className="-ml-1 rounded-md p-2 text-graphite-600 hover:bg-mist lg:hidden" aria-label={t.history}>
          <History className="h-5 w-5" strokeWidth={1.75} />
        </button>

        <div className="min-w-0 flex-1">
          {conversation && editing ? (
            <div className="flex items-center gap-2">
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={120}
                autoFocus
                onKeyDown={(e) => e.key === "Enter" && void saveTitle()}
                className="h-9 w-full rounded-md border border-mist-200 px-2.5 text-sm outline-none focus:border-brand"
              />
              <button type="button" onClick={saveTitle} className="rounded-md p-2 text-brand hover:bg-mist" aria-label={common.save}>
                <Check className="h-4 w-4" strokeWidth={2} />
              </button>
              <button type="button" onClick={() => { setEditing(false); setTitle(conversation.title); }} className="rounded-md p-2 hover:bg-mist" aria-label={common.cancel}>
                <X className="h-4 w-4" strokeWidth={2} />
              </button>
            </div>
          ) : (
            <>
              <h1 className="truncate text-[15px] font-semibold">{conversation ? title || t.untitled : t.newChat}</h1>
              {vehicleLabel && (
                <p className="flex items-center gap-1.5 truncate text-xs text-graphite-500">
                  <Car className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  {vehicleLabel}
                </p>
              )}
            </>
          )}
        </div>

        {conversation && !editing && (
          <button
            type="button"
            onClick={() => setDrawer(true)}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-mist-200 px-3 text-sm font-medium hover:border-graphite-500"
          >
            {diagState === "loading" ? (
              <Loader2 className="h-4 w-4 animate-spin text-graphite-500" aria-hidden="true" />
            ) : (
              <span className={clsx("h-2 w-2 rounded-full", statusTone(diagnosis))} aria-hidden="true" />
            )}
            <span className="hidden sm:inline">{dt.title}</span>
            <ClipboardList className="h-4 w-4 sm:hidden" strokeWidth={1.75} aria-label={dt.title} />
          </button>
        )}
        {conversation && !editing && (
          <button type="button" onClick={() => setEditing(true)} className="rounded-md p-2 text-graphite-600 hover:bg-mist" aria-label={t.rename} title={t.rename}>
            <Pencil className="h-4 w-4" strokeWidth={1.75} />
          </button>
        )}
        {conversation && !editing && (
          <button type="button" onClick={() => setConfirming((v) => !v)} className="rounded-md p-2 text-graphite-600 hover:bg-mist hover:text-red-600" aria-label={common.delete} title={common.delete}>
            <Trash2 className="h-4 w-4" strokeWidth={1.75} />
          </button>
        )}
        {conversation && (
          <Link href="/assistente" className="rounded-md p-2 text-graphite-600 hover:bg-mist lg:hidden" aria-label={t.newChat}>
            <Plus className="h-5 w-5" strokeWidth={1.75} />
          </Link>
        )}
      </div>

      {conversation && confirming && (
        <div className="border-b border-mist-200 bg-white px-4 py-3 lg:px-6">
          <ConfirmDelete
            key="armed"
            startArmed
            onCancel={() => setConfirming(false)}
            action={deleteConversation.bind(null, conversation.id)}
            label={common.delete}
            confirmLabel={common.confirmDelete}
            cancelLabel={common.cancel}
          />
        </div>
      )}

      {conversation && diagnosis && (
        <button
          type="button"
          onClick={() => setDrawer(true)}
          className="flex items-center gap-3 border-b border-mist-200 bg-white px-4 py-2.5 text-left hover:bg-mist/40 lg:px-6"
        >
          <span className={clsx("h-2 w-2 shrink-0 rounded-full", statusTone(diagnosis))} aria-hidden="true" />
          <span className="shrink-0 text-xs font-semibold">{dt.status[diagnosis.status]}</span>
          <span className="min-w-0 flex-1 truncate text-xs text-graphite-600">
            {diagnosis.causes[0] ? `${diagnosis.causes[0].title} · ${dt.likelihood[diagnosis.causes[0].likelihood]}` : diagnosis.summary}
          </span>
          <span className="hidden shrink-0 text-xs font-medium text-brand sm:inline">{dt.open}</span>
        </button>
      )}

      <DiagnosisDrawer
        t={dt}
        locale={locale}
        diagnosis={diagnosis}
        updatedAt={diagnosisAt}
        state={diagState}
        open={drawer}
        onClose={() => setDrawer(false)}
        onRetry={() => void refreshDiagnosis()}
        closeLabel={t.close}
        footer={
          diagnosis && conversation ? (
            allowReports ? (
              <div className="space-y-2">
                {reportState === "error" && <p className="text-xs text-red-700">{dt.reportError}</p>}
                {reportFile && reportState !== "loading" && (
                  <div className="grid grid-cols-2 gap-2" data-testid="report-ready">
                    <a
                      href={reportFile.url}
                      target="_blank"
                      rel="noopener"
                      className="flex h-11 items-center justify-center gap-2 rounded-lg border border-mist-300 bg-white text-sm font-medium text-graphite-900 hover:bg-mist"
                    >
                      <FileDown className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      {dt.reportOpen}
                    </a>
                    <button
                      type="button"
                      onClick={() => void shareReport()}
                      className="flex h-11 items-center justify-center gap-2 rounded-lg border border-mist-300 bg-white text-sm font-medium text-graphite-900 hover:bg-mist"
                    >
                      <Share className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      {dt.reportShare}
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => void downloadReport()}
                  disabled={reportState === "loading" || diagState === "loading"}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand text-sm font-medium text-white hover:bg-brand-dark disabled:opacity-60"
                >
                  {reportState === "loading" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <FileDown className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />}
                  {reportState === "loading" ? dt.reportGenerating : dt.report}
                </button>
              </div>
            ) : (
              <p className="flex items-center gap-2 text-xs text-graphite-600">
                <Lock className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                {dt.reportPlan}
              </p>
            )
          ) : null
        }
        saveVehicleHref={
          conversation && !hasGarageVehicle && diagnosis?.vehicle.make && diagnosis.vehicle.model
            ? `/garagem/novo?${new URLSearchParams({
                marca: diagnosis.vehicle.make,
                modelo: diagnosis.vehicle.model,
                ...(diagnosis.vehicle.year ? { ano: String(diagnosis.vehicle.year) } : {}),
                ...(diagnosis.vehicle.engine ? { motor: diagnosis.vehicle.engine } : {}),
                conversa: conversation.id,
              }).toString()}`
            : null
        }
      />

      {/* Mensagens */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl px-4 py-6 lg:px-6">
          {empty ? (
            <div className="py-6 sm:py-12">
              <h2 className="h-display text-2xl">{t.emptyTitle}</h2>
              <p className="mt-2 max-w-lg text-[15px] leading-relaxed text-graphite-600">{t.emptyText}</p>

              {!conversation && (
                <div className="mt-8 max-w-md">
                  <label className="mb-1.5 block text-sm font-medium" htmlFor="vehicle-select">{t.vehicle}</label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <select
                      id="vehicle-select"
                      value={vehicleId}
                      onChange={(e) => setVehicleId(e.target.value)}
                      className="h-11 w-full min-w-0 appearance-none sm:flex-1 rounded-lg border border-mist-200 bg-white bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 20 20%22 fill=%22none%22 stroke=%22%236B717C%22 stroke-width=%221.75%22><path d=%22m6 8 4 4 4-4%22/></svg>')] bg-[length:18px] bg-[right_0.75rem_center] bg-no-repeat px-3 pr-10 text-[15px] outline-none focus:border-brand"
                    >
                      <option value="">{t.noVehicle}</option>
                      {vehicles.map((v) => (
                        <option key={v.id} value={v.id}>{v.label}</option>
                      ))}
                    </select>
                    {vehicles.length === 0 && (
                      <Link href="/garagem/novo" className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-mist-200 bg-white px-3 text-sm hover:border-graphite-500">
                        <Plus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                        {t.addVehicle}
                      </Link>
                    )}
                  </div>
                </div>
              )}

              <div className="mt-8 grid gap-2 sm:grid-cols-2">
                {t.suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      setInput(s);
                      inputRef.current?.focus();
                    }}
                    className="rounded-lg border border-mist-200 bg-white px-4 py-3 text-left text-sm text-graphite-600 transition-colors hover:border-graphite-500 hover:text-graphite"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <ol className="space-y-6">
              {messages.map((m) => (
                <li key={m.id} className={clsx("flex gap-3", m.role === "user" && "justify-end")}>
                  {m.role === "assistant" && (
                    <LogoMark className="mt-0.5 h-9 w-9" label="TORQ AI" />
                  )}
                  {m.role === "user" ? (
                    <div className="flex max-w-[85%] flex-col items-end gap-2">
                      {m.attachments?.some((a) => a.kind === "image") && (
                        <div className="grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap sm:justify-end">
                          {m.attachments
                            .filter((a) => a.kind === "image")
                            .map((a) =>
                              a.url ? (
                                <button key={a.id} type="button" onClick={() => setViewer(a.url)} className="overflow-hidden rounded-lg border border-mist-200">
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img src={a.url} alt={t.photoAlt} className="h-28 w-28 object-cover sm:h-32 sm:w-32" />
                                </button>
                              ) : null,
                            )}
                        </div>
                      )}
                      {m.content && (
                        <div className="whitespace-pre-wrap rounded-xl rounded-tr-sm bg-graphite px-4 py-3 text-[15px] leading-relaxed text-white">
                          {m.attachments?.some((a) => a.kind === "audio") && (
                            <span className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-white/60">
                              <Mic className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                              {t.dictated}
                            </span>
                          )}
                          {m.content}
                        </div>
                      )}
                    </div>
                  ) : m.content ? (
                    <div className="prose-torq min-w-0 flex-1 rounded-xl rounded-tl-sm border border-mist-200 bg-white px-5 py-4">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 rounded-xl border border-mist-200 bg-white px-5 py-4 text-sm text-graphite-500" role="status">
                      <span className="flex gap-1" aria-hidden="true">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand" />
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand [animation-delay:150ms]" />
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand [animation-delay:300ms]" />
                      </span>
                      {t.thinking}
                    </div>
                  )}
                </li>
              ))}
            </ol>
          )}
          <div ref={endRef} />
        </div>
      </div>

      {/* Campo de mensagem */}
      <div className="border-t border-mist-200 bg-white">
        <div className="mx-auto w-full max-w-3xl space-y-3 px-4 py-3 lg:px-6 lg:py-4">
          {notice && <Alert tone="info">{t.pendingLoaded}</Alert>}
          {error && <Alert>{t.errors[error]}</Alert>}
          {planNotice && (
            <Alert tone="info">
              <span className="flex items-center gap-2">
                <Lock className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                {t.mediaPlan}
              </span>
            </Alert>
          )}
          {pending.length > 0 && (
            <ul className="flex flex-wrap gap-2" aria-label={t.attach}>
              {pending.map((p) => (
                <li key={p.localId} className="relative">
                  {p.kind === "image" ? (
                    <div className="relative h-16 w-16 overflow-hidden rounded-lg border border-mist-200 bg-mist">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {p.preview && <img src={p.preview} alt={t.photoAlt} className="h-full w-full object-cover" />}
                      {p.status === "uploading" && (
                        <span className="absolute inset-0 flex items-center justify-center bg-white/70" role="status" aria-label={t.uploading}>
                          <Loader2 className="h-5 w-5 animate-spin text-graphite" aria-hidden="true" />
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="flex h-16 items-center gap-2 rounded-lg border border-mist-200 bg-mist px-3 text-xs font-medium">
                      <Mic className="h-4 w-4 text-graphite-600" strokeWidth={1.75} aria-hidden="true" />
                      {t.dictated} · {clock(Math.round((p.durationMs ?? 0) / 1000))}
                    </div>
                  )}
                  {p.status === "ready" && (
                    <button
                      type="button"
                      onClick={() => void removePending(p)}
                      className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-graphite text-white"
                      aria-label={t.removeAttachment}
                    >
                      <X className="h-3 w-3" strokeWidth={2.5} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            data-testid="photo-input"
            onChange={(e) => {
              void addImages(e.target.files);
              e.target.value = "";
            }}
          />
          {noiseOn && !streaming && recorder.state !== "recording" && !transcribing && (
            noise.state === "recording" ? (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3" role="status" data-testid="noise-recording">
                <div className="flex items-center gap-3">
                  <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-500" aria-hidden="true" />
                  <span className="text-sm font-medium">{t.noise.recording}</span>
                  <span className="tabular-nums text-sm text-graphite-600">
                    {clock(noise.elapsed)} / {clock(NOISE_MAX_SECONDS)}
                  </span>
                  <button type="button" onClick={noise.cancel} className="ml-auto flex h-9 w-9 items-center justify-center rounded-lg text-graphite-600 hover:bg-white" aria-label={t.cancelRecording} title={t.cancelRecording}>
                    <Trash2 className="h-[18px] w-[18px]" strokeWidth={1.75} />
                  </button>
                  <button type="button" onClick={noise.stop} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-red-600 px-3 text-sm font-medium text-white hover:bg-red-700">
                    <Check className="h-4 w-4" strokeWidth={2} />
                    {t.noise.stop}
                  </button>
                </div>
                <p className="mt-2 text-xs text-graphite-600">{t.noise.hint}</p>
              </div>
            ) : noiseBusy ? (
              <div className="flex items-center gap-2 px-1 text-sm text-graphite-600" role="status">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                {t.noise.analyzing}
              </div>
            ) : (
              <div>
                <button
                  type="button"
                  onClick={() => void recordNoise()}
                  className="inline-flex h-9 items-center gap-2 rounded-lg border border-mist-200 bg-white px-3 text-sm text-graphite-700 hover:border-graphite-500"
                  data-testid="noise-button"
                >
                  <AudioWaveform className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  {t.noise.button}
                  <span className="rounded bg-accent/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-graphite-700">{t.noise.badge}</span>
                </button>
              </div>
            )
          )}
          <form onSubmit={onSubmit} className="flex items-end gap-1.5 rounded-xl border border-mist-200 bg-white p-2 focus-within:border-brand">
            {recorder.state === "recording" ? (
              <div className="flex min-h-[40px] flex-1 items-center gap-3 px-2" role="status">
                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-500" aria-hidden="true" />
                <span className="text-sm font-medium">{t.recording}</span>
                <span className="tabular-nums text-sm text-graphite-600">
                  {clock(recorder.elapsed)}
                  <span className="hidden sm:inline"> / 2:00</span>
                </span>
                <button
                  type="button"
                  onClick={recorder.cancel}
                  className="ml-auto flex h-9 w-9 items-center justify-center rounded-lg text-graphite-600 hover:bg-mist hover:text-graphite"
                  aria-label={t.cancelRecording}
                  title={t.cancelRecording}
                >
                  <Trash2 className="h-[18px] w-[18px]" strokeWidth={1.75} />
                </button>
              </div>
            ) : transcribing ? (
              <div className="flex min-h-[40px] flex-1 items-center gap-2 px-2 text-sm text-graphite-600" role="status">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                {t.transcribing}
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => (allowMedia ? fileRef.current?.click() : setPlanNotice(true))}
                  disabled={streaming}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-graphite-600 transition-colors hover:bg-mist hover:text-graphite disabled:opacity-40"
                  aria-label={t.attach}
                  title={t.attach}
                >
                  <Paperclip className="h-5 w-5" strokeWidth={1.75} />
                </button>
                <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder={t.placeholder}
              rows={1}
              maxLength={MAX_CHARS}
              aria-label={t.placeholder}
              className="max-h-[200px] min-h-[40px] min-w-0 flex-1 resize-none bg-transparent px-2 py-2 text-[15px] leading-relaxed outline-none placeholder:text-graphite-500 focus-visible:ring-0 focus-visible:ring-offset-0"
            />
              </>
            )}
            {!streaming && !transcribing && noise.state !== "recording" && !noiseBusy && (
              <button
                type="button"
                onClick={() => void toggleRecording()}
                className={clsx(
                  "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition-colors",
                  recorder.state === "recording" ? "bg-red-600 text-white hover:bg-red-700" : "text-graphite-600 hover:bg-mist hover:text-graphite",
                )}
                aria-label={recorder.state === "recording" ? t.stopRecording : t.record}
                title={recorder.state === "recording" ? t.stopRecording : t.record}
              >
                {recorder.state === "recording" ? <Check className="h-5 w-5" strokeWidth={2} /> : <Mic className="h-5 w-5" strokeWidth={1.75} />}
              </button>
            )}
            {streaming ? (
              // Chaves diferentes: o botão Parar nunca é reaproveitado como botão Enviar
              // (evita reenviar a mensagem quando a troca acontece durante o clique).
              <button
                key="stop"
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  abortRef.current?.abort();
                }}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-graphite text-white hover:bg-graphite-800"
                aria-label={t.stop}
                title={t.stop}
              >
                <Square className="h-3.5 w-3.5 fill-current" strokeWidth={2} />
              </button>
            ) : (
              <button
                key="send"
                type="submit"
                disabled={
                  (!input.trim() && !pending.some((p) => p.kind === "image" && p.status === "ready")) ||
                  pending.some((p) => p.status === "uploading") ||
                  transcribing ||
                  recorder.state === "recording" ||
                  noise.state === "recording" ||
                  noiseBusy
                }
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand text-white transition-colors hover:bg-brand-dark disabled:bg-mist-300"
                aria-label={t.send}
                title={t.send}
              >
                <ArrowUp className="h-5 w-5" strokeWidth={2} />
              </button>
            )}
          </form>
          <div className="flex flex-col gap-1 text-[11px] text-graphite-500 sm:flex-row sm:justify-between">
            <span>{t.disclaimer}</span>
            {left !== null && (
              <span className="shrink-0">
                {perDiagnosis ? (left === 1 ? t.remainingDiagOne : fmt(t.remainingDiag, { n: left })) : left === 1 ? t.remainingOne : fmt(t.remaining, { n: left })}
              </span>
            )}
          </div>
          {left !== null && limit ? (
            left <= 0 ? (
              <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-800" role="status" data-testid="usage-alert-100">
                {perDiagnosis ? t.usageFullDiag : t.usageFull}{" "}
                <a href={perDiagnosis ? "/conta/assinatura#extras" : "/conta/assinatura"} className="font-medium underline" data-testid="buy-extra-link">{perDiagnosis ? t.buyExtra : t.seePlans}</a>
              </p>
            ) : (limit - left) / limit >= 0.8 ? (
              <p className="rounded-md bg-accent/15 px-3 py-2 text-xs text-graphite" role="status" data-testid="usage-alert-80">
                {fmt(perDiagnosis ? t.usageHighDiag : t.usageHigh, { p: Math.round(((limit - left) / limit) * 100), n: left })}
              </p>
            ) : null
          ) : null}
        </div>
      </div>

      {viewer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-graphite/90 p-4" role="dialog" aria-modal="true" aria-label={t.photoAlt}>
          <button type="button" onClick={() => setViewer(null)} className="absolute right-4 top-4 rounded-md p-2 text-white hover:bg-white/10" aria-label={t.closeViewer}>
            <X className="h-6 w-6" strokeWidth={1.75} />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={viewer} alt={t.photoAlt} className="max-h-full max-w-full rounded-lg object-contain" />
        </div>
      )}
    </div>
  );
}
