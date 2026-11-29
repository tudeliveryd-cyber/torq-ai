import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Chat } from "@/components/assistant/chat";
import { getDictionary } from "@/lib/i18n/server";
import { createClient, requireUser } from "@/lib/supabase/server";
import { getUsage } from "@/lib/usage";
import { isUuid } from "@/lib/validations/common";
import { signedUrls, type AttachmentRow } from "@/lib/media/server";
import type { MessageAttachment } from "@/components/assistant/chat";
import { vehicleLabel, type Conversation, type Message, type Vehicle } from "@/lib/supabase/types";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const { t } = await getDictionary();
  if (!isUuid(id)) return { title: t.app.assistant.title };
  const supabase = await createClient();
  const { data } = await supabase.from("conversations").select("title").eq("id", id).maybeSingle();
  return { title: data?.title || t.app.assistant.title };
}

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/assistente/${id}`);
  if (!isUuid(id)) notFound();

  const supabase = await createClient();
  const { data: conv } = await supabase.from("conversations").select("*").eq("id", id).maybeSingle();
  if (!conv) notFound();
  const conversation = conv as Conversation;

  const [{ t, locale }, { data: msgs }, vehicleRes, usage, { data: files }] = await Promise.all([
    getDictionary(),
    supabase.from("messages").select("id, role, content, created_at").eq("conversation_id", id).order("created_at", { ascending: true }),
    conversation.vehicle_id
      ? supabase.from("vehicles").select("*").eq("id", conversation.vehicle_id).maybeSingle()
      : Promise.resolve({ data: null }),
    getUsage(supabase, user.id),
    supabase
      .from("attachments")
      .select("*")
      .eq("conversation_id", id)
      .eq("uploaded", true)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: true }),
  ]);
  const fileRows = (files ?? []) as AttachmentRow[];
  const urls = await signedUrls(supabase, fileRows.map((f) => f.storage_path));
  const byMessage = new Map<string, MessageAttachment[]>();
  for (const f of fileRows) {
    if (!f.message_id) continue;
    const list = byMessage.get(f.message_id) ?? [];
    list.push({ id: f.id, kind: f.kind, url: urls.get(f.storage_path) ?? null, durationMs: f.duration_ms });
    byMessage.set(f.message_id, list);
  }
  const vehicle = vehicleRes.data as Vehicle | null;
  const messages = (msgs ?? []) as Pick<Message, "id" | "role" | "content" | "created_at">[];
  const last = messages.at(-1);
  const diagnosisStale =
    !!last &&
    last.role === "assistant" &&
    (!conversation.diagnosis_at || new Date(conversation.diagnosis_at) < new Date(last.created_at));

  return (
    <Chat
      key={id}
      t={t.app.assistant}
      dt={t.app.diagnosis}
      locale={locale}
      initialDiagnosis={conversation.diagnosis}
      initialDiagnosisAt={conversation.diagnosis_at}
      diagnosisStale={diagnosisStale}
      hasGarageVehicle={!!vehicle}
      common={t.app.common}
      conversation={{ id: conversation.id, title: conversation.title }}
      initialMessages={messages.map(({ id, role, content }) => ({ id, role, content, attachments: byMessage.get(id) }))}
      vehicles={[]}
      vehicleLabel={vehicle ? vehicleLabel(vehicle) : null}
      preselectedVehicleId={null}
      remaining={usage?.remaining ?? null}
      limit={usage?.limit ?? null}
      perDiagnosis={usage?.plan.quota_unit === "diagnosis"}
      allowMedia={!!usage?.plan.allow_media}
      allowReports={!!usage?.plan.allow_reports}
    />
  );
}
