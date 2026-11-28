"use client";

import Link from "@/components/app/app-link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FileAudio, Image as ImageIcon, Loader2, ShieldCheck, Trash2 } from "lucide-react";
import { deleteAllAttachments, deleteAttachment } from "@/app/actions/attachments";
import { ConfirmDelete } from "@/components/app/confirm-delete";
import { Alert } from "@/components/ui/field";
import { fmt } from "@/lib/i18n/format";
import { formatDate } from "@/lib/format";
import type { Dictionary } from "@/lib/i18n/dictionaries/pt";
import type { Locale } from "@/lib/i18n/config";

export interface FileItem {
  id: string;
  kind: "image" | "audio";
  url: string | null;
  sizeBytes: number;
  durationMs: number | null;
  transcript: string | null;
  createdAt: string;
  expiresAt: string;
  conversationId: string | null;
}

const size = (b: number) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const duration = (ms: number | null) => {
  const s = Math.round((ms ?? 0) / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export function FilesList({
  t,
  common,
  locale,
  items: initial,
}: {
  t: Dictionary["app"]["files"];
  common: Dictionary["app"]["common"];
  locale: Locale;
  items: FileItem[];
}) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [, start] = useTransition();

  function remove(id: string) {
    setBusy(id);
    start(async () => {
      const res = await deleteAttachment(id);
      if (res.ok) setItems((list) => list.filter((i) => i.id !== id));
      setBusy(null);
      router.refresh();
    });
  }

  const total = items.reduce((acc, i) => acc + i.sizeBytes, 0);

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3 rounded-lg border border-mist-200 bg-white p-4 text-sm text-graphite-600">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-graphite-600" strokeWidth={1.75} aria-hidden="true" />
        {t.privacy}
      </div>

      {done && <Alert tone="success">{t.deleted}</Alert>}

      {items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-mist-300 bg-white px-6 py-14 text-center text-sm text-graphite-600">{t.empty}</p>
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-graphite-600">{fmt(t.total, { n: items.length, size: size(total) })}</p>
            <ConfirmDelete
              label={t.deleteAll}
              confirmLabel={common.confirmDelete}
              cancelLabel={common.cancel}
              warning={t.deleteAllWarn}
              action={async () => {
                await deleteAllAttachments();
                setItems([]);
                setDone(true);
                router.refresh();
              }}
            />
          </div>

          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
              <li key={item.id} className="overflow-hidden rounded-xl border border-mist-200 bg-white">
                {item.kind === "image" ? (
                  item.url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.url} alt={t.photo} className="aspect-[4/3] w-full bg-mist object-cover" loading="lazy" />
                  ) : (
                    <div className="flex aspect-[4/3] items-center justify-center bg-mist">
                      <ImageIcon className="h-6 w-6 text-graphite-500" strokeWidth={1.5} aria-hidden="true" />
                    </div>
                  )
                ) : (
                  <div className="space-y-3 bg-mist p-4">
                    <div className="flex items-center gap-2 text-sm font-medium">
                      <FileAudio className="h-5 w-5 text-graphite-600" strokeWidth={1.5} aria-hidden="true" />
                      {t.recording} · {duration(item.durationMs)}
                    </div>
                    {item.url && <audio controls preload="none" src={item.url} className="h-9 w-full" />}
                    {item.transcript && <p className="line-clamp-3 text-xs leading-relaxed text-graphite-600">“{item.transcript}”</p>}
                  </div>
                )}
                <div className="space-y-1 p-4 text-xs text-graphite-600">
                  <p>{fmt(t.sent, { date: formatDate(item.createdAt, locale) })} · {size(item.sizeBytes)}</p>
                  <p className="text-graphite-500">{fmt(t.expires, { date: formatDate(item.expiresAt, locale) })}</p>
                  <div className="flex items-center justify-between pt-2">
                    {item.conversationId ? (
                      <Link href={`/assistente/${item.conversationId}`} className="font-medium text-brand hover:text-brand-dark">
                        {t.openConversation}
                      </Link>
                    ) : (
                      <span className="text-graphite-500">{t.pending}</span>
                    )}
                    <button
                      type="button"
                      onClick={() => remove(item.id)}
                      disabled={busy === item.id}
                      className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                    >
                      {busy === item.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />}
                      {common.delete}
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
