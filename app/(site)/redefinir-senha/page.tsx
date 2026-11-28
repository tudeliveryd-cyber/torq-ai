import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { ResetForm } from "@/components/auth/forms";
import { getDictionary } from "@/lib/i18n/server";
import { cookies } from "next/headers";
import { requireUser } from "@/lib/supabase/server";
import { RECOVERY_COOKIE, isValidRecoveryToken } from "@/lib/password-recovery";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDictionary();
  return { title: t.auth.reset.title, robots: { index: false } };
}

export default async function ResetPage() {
  const user = await requireUser("/redefinir-senha");
  const { t } = await getDictionary();
  // Sem o link de recuperação recente, a troca exige a senha atual (B4)
  const recovery = isValidRecoveryToken((await cookies()).get(RECOVERY_COOKIE)?.value, user.id);
  return (
    <AuthCard title={t.auth.reset.title} subtitle={t.auth.reset.subtitle}>
      <ResetForm t={t.auth} continueLabel={t.app.nav.dashboard} askCurrent={!recovery} />
    </AuthCard>
  );
}
