"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient, requireUser } from "@/lib/supabase/server";
import { setLocale } from "@/app/actions/locale";

export interface AccountState {
  ok?: boolean;
  error?: "name" | "generic";
}

const schema = z.object({
  fullName: z.string().trim().min(2).max(120),
  locale: z.enum(["pt", "es"]),
});

export async function updateAccount(_: AccountState, formData: FormData): Promise<AccountState> {
  const user = await requireUser("/conta");
  const parsed = schema.safeParse({
    fullName: formData.get("fullName"),
    locale: formData.get("locale"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.path[0] === "fullName" ? "name" : "generic" };

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: parsed.data.fullName, locale: parsed.data.locale }) // o tipo de conta só é alterado pelo administrador
    .eq("id", user.id);
  if (error) return { error: "generic" };

  await setLocale(parsed.data.locale);
  revalidatePath("/", "layout");
  return { ok: true };
}
