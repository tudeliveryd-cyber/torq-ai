import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/auth/auth-card";
import { LoginForm } from "@/components/auth/forms";
import { NotConfigured } from "@/components/auth/not-configured";
import { getDictionary } from "@/lib/i18n/server";
import { googleAuthEnabled, isSupabaseConfigured } from "@/lib/env";
import { safeNext } from "@/lib/validations/auth";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDictionary();
  return { title: t.auth.login.submit, robots: { index: false }, alternates: { canonical: t.auth.paths.login } };
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; erro?: string; sessao?: string }> }) {
  const { t } = await getDictionary();
  const sp = await searchParams;
  return (
    <AuthCard
      title={t.auth.login.title}
      subtitle={t.auth.login.subtitle}
      footer={
        <>
          {t.auth.login.noAccount}{" "}
          <Link href={t.auth.paths.signup} className="tap font-medium text-brand hover:text-brand-dark">{t.auth.login.create}</Link>
        </>
      }
    >
      {isSupabaseConfigured ? (
        <LoginForm t={t.auth} next={safeNext(sp.next)} google={googleAuthEnabled} linkError={sp.erro === "link"} sessionEnded={sp.sessao === "encerrada"} />
      ) : (
        <NotConfigured t={t.auth} />
      )}
    </AuthCard>
  );
}
