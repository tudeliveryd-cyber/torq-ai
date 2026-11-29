import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/auth/auth-card";
import { ForgotForm } from "@/components/auth/forms";
import { NotConfigured } from "@/components/auth/not-configured";
import { getDictionary } from "@/lib/i18n/server";
import { isSupabaseConfigured } from "@/lib/env";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDictionary();
  return { title: t.auth.forgot.title, robots: { index: false } };
}

export default async function ForgotPage() {
  const { t } = await getDictionary();
  return (
    <AuthCard
      title={t.auth.forgot.title}
      subtitle={t.auth.forgot.subtitle}
      footer={<Link href={t.auth.paths.login} className="tap font-medium text-brand hover:text-brand-dark">{t.auth.forgot.back}</Link>}
    >
      {isSupabaseConfigured ? <ForgotForm t={t.auth} /> : <NotConfigured t={t.auth} />}
    </AuthCard>
  );
}
