import { AssistantFrame } from "@/components/assistant/assistant-frame";
import { getDictionary } from "@/lib/i18n/server";
import { createClient, requireUser } from "@/lib/supabase/server";
import type { Conversation, Vehicle } from "@/lib/supabase/types";

export default async function AssistantLayout({ children }: { children: React.ReactNode }) {
  await requireUser("/assistente");
  const supabase = await createClient();
  const [{ t, locale }, { data: convs }, { data: vehicles }] = await Promise.all([
    getDictionary(),
    supabase.from("conversations").select("id, title, vehicle_id, updated_at").order("updated_at", { ascending: false }).limit(100),
    supabase.from("vehicles").select("id, make, model"),
  ]);

  const names = new Map(((vehicles ?? []) as Pick<Vehicle, "id" | "make" | "model">[]).map((v) => [v.id, `${v.make} ${v.model}`]));
  const items = ((convs ?? []) as Pick<Conversation, "id" | "title" | "vehicle_id" | "updated_at">[]).map((c) => ({
    id: c.id,
    title: c.title,
    updatedAt: c.updated_at,
    vehicle: c.vehicle_id ? (names.get(c.vehicle_id) ?? null) : null,
  }));

  return (
    <AssistantFrame t={t.app.assistant} locale={locale} conversations={items}>
      {children}
    </AssistantFrame>
  );
}
