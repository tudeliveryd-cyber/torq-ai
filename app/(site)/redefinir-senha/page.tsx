import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { ResetForm } from "@/components/auth/forms";
import { getDictionary } from "@/lib/i18n/server";
import { requireUser } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDictionary();
  return { title: t.auth.reset.title, robots: { index: false } };
}

export default async function ResetPage() {
  await requireUser("/redefinir-senha");
  const { t } = await getDictionary();
  return (
    <AuthCard title={t.auth.reset.title} subtitle={t.auth.reset.subtitle}>
      <ResetForm t={t.auth} continueLabel={t.app.nav.dashboard} />
    </AuthCard>
  );
}
