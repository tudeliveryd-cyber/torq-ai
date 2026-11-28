import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/auth/auth-card";
import { SignupForm } from "@/components/auth/forms";
import { NotConfigured } from "@/components/auth/not-configured";
import { getDictionary } from "@/lib/i18n/server";
import { googleAuthEnabled, isSupabaseConfigured } from "@/lib/env";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDictionary();
  return { title: t.auth.signup.title };
}

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ perfil?: string; plano?: string; periodo?: string }> }) {
  const { t } = await getDictionary();
  const sp = await searchParams;
  // Sem plano gratuito: depois do cadastro a pessoa vai direto escolher (ou concluir) o plano
  const paid = ["plus", "pro", "business"].includes(sp.plano ?? "");
  // Tipo sugerido: ?perfil=oficina|mecanico, ou pelo plano escolhido (BUSINESS é para oficinas)
  const defaultType = sp.perfil === "oficina" || (sp.perfil !== "mecanico" && sp.plano === "business") ? "workshop" : "mechanic";
  const next = paid ? `/conta/assinatura?plano=${sp.plano}&periodo=${sp.periodo === "anual" ? "anual" : "mensal"}` : "/conta/assinatura";
  return (
    <AuthCard
      title={t.auth.signup.title}
      subtitle={t.auth.signup.subtitle}
      footer={
        <>
          {t.auth.signup.haveAccount}{" "}
          <Link href="/entrar" className="font-medium text-brand hover:text-brand-dark">{t.auth.signup.login}</Link>
        </>
      }
    >
      {isSupabaseConfigured ? (
        <SignupForm t={t.auth} google={googleAuthEnabled} next={next} defaultType={defaultType} />
      ) : (
        <NotConfigured t={t.auth} />
      )}
    </AuthCard>
  );
}
