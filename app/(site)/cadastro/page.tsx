import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/auth/auth-card";
import { SignupForm } from "@/components/auth/forms";
import { NotConfigured } from "@/components/auth/not-configured";
import { getDictionary } from "@/lib/i18n/server";
import { googleAuthEnabled, isSupabaseConfigured } from "@/lib/env";
import { PAID_PLANS } from "@/lib/config/plans";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDictionary();
  return { title: t.auth.signup.title, alternates: { canonical: t.auth.paths.signup } };
}

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ perfil?: string; plano?: string; periodo?: string; segmento?: string }> }) {
  const { t } = await getDictionary();
  const sp = await searchParams;
  // Sem plano gratuito: depois do cadastro a pessoa vai direto escolher (ou concluir) o plano
  const paid = (PAID_PLANS as readonly string[]).includes(sp.plano ?? "");
  // Tipo sugerido: ?perfil=oficina|mecanico, ou pelo plano escolhido (BUSINESS é para oficinas)
  const defaultType = sp.perfil === "oficina" || (sp.perfil !== "mecanico" && (sp.plano === "business" || sp.plano === "heavy")) ? "workshop" : "mechanic";
  // Segmento sugerido: ?segmento=pesados ou um plano com caminhões/máquinas
  const heavyPlans = ["heavy", "caminhoes", "multi", "maquinas", "heavy_plus", "business_total"];
  const defaultSegment = sp.segmento === "pesados" || heavyPlans.includes(sp.plano ?? "") ? "heavy" : "light";
  const periodo = sp.periodo === "anual" || sp.periodo === "semestral" ? sp.periodo : "mensal";
  const next = paid ? `/conta/assinatura?plano=${sp.plano}&periodo=${periodo}` : "/conta/assinatura";
  return (
    <AuthCard
      title={t.auth.signup.title}
      subtitle={t.auth.signup.subtitle}
      footer={
        <>
          {t.auth.signup.haveAccount}{" "}
          <Link href={t.auth.paths.login} className="tap font-medium text-brand hover:text-brand-dark">{t.auth.signup.login}</Link>
        </>
      }
    >
      {isSupabaseConfigured ? (
        <SignupForm t={t.auth} google={googleAuthEnabled} next={next} defaultType={defaultType} defaultSegment={defaultSegment} />
      ) : (
        <NotConfigured t={t.auth} />
      )}
    </AuthCard>
  );
}
