import type { Metadata } from "next";
import { PageHeader } from "@/components/app/app-shell";
import { BackLink } from "@/components/app/back-link";
import { FilesList, type FileItem } from "@/components/app/files-list";
import { getDictionary } from "@/lib/i18n/server";
import { createClient, requireUser } from "@/lib/supabase/server";
import { signedUrls, type AttachmentRow } from "@/lib/media/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDictionary();
  return { title: t.app.files.title };
}

export default async function FilesPage() {
  await requireUser("/conta/arquivos");
  const supabase = await createClient();
  const [{ t, locale }, { data }] = await Promise.all([
    getDictionary(),
    supabase
      .from("attachments")
      .select("*")
      .eq("uploaded", true)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false })
      .limit(300),
  ]);
  const rows = (data ?? []) as AttachmentRow[];
  const urls = await signedUrls(supabase, rows.map((r) => r.storage_path));
  const items: FileItem[] = rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    url: urls.get(r.storage_path) ?? null,
    sizeBytes: r.size_bytes,
    durationMs: r.duration_ms,
    transcript: r.transcript,
    createdAt: r.created_at,
    expiresAt: r.expires_at,
    conversationId: r.conversation_id,
  }));

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-8 sm:py-10">
      <BackLink href="/conta" label={t.app.account.title} />
      <PageHeader title={t.app.files.title} subtitle={t.app.files.subtitle} />
      <FilesList t={t.app.files} common={t.app.common} locale={locale} items={items} />
    </div>
  );
}
