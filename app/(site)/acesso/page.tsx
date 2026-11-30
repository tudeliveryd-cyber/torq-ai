import type { Metadata } from "next";
import { KeyRound } from "lucide-react";
import { AuthCard } from "@/components/auth/auth-card";
import { getLocale } from "@/lib/i18n/server";

export const metadata: Metadata = { title: "TORQ AI", robots: { index: false, follow: false } };

const TEXT = {
  pt: { title: "Seu acesso ao TORQ AI", subtitle: "Sua conta já foi criada. Toque no botão para criar sua senha e entrar.", button: "Criar minha senha", invalid: "Este link não é válido. Peça um novo link ou use “Esqueci minha senha” na tela de entrar.", login: "Ir para entrar" },
  es: { title: "Su acceso a TORQ AI", subtitle: "Su cuenta ya fue creada. Toque el botón para crear su contraseña e ingresar.", button: "Crear mi contraseña", invalid: "Este enlace no es válido. Pida un nuevo enlace o use “Olvidé mi contraseña” en la pantalla de ingreso.", login: "Ir a ingresar" },
};

/**
 * Conta criada pelo administrador: a pessoa toca no botão para usar o link e criar a senha.
 * O link só é verificado no toque (a prévia do WhatsApp abre esta página, mas não gasta o link).
 */
export default async function AccessPage({ searchParams }: { searchParams: Promise<{ t?: string; l?: string }> }) {
  const sp = await searchParams;
  const locale = sp.l === "es" || sp.l === "pt" ? sp.l : await getLocale();
  const x = TEXT[locale];
  const token = /^[A-Za-z0-9_-]{16,200}$/.test(sp.t ?? "") ? sp.t! : null;
  return (
    <AuthCard title={x.title} subtitle={token ? x.subtitle : undefined}>
      {token ? (
        <a
          href={`/auth/callback?token_hash=${encodeURIComponent(token)}&type=recovery&next=/redefinir-senha`}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-brand text-[15px] font-semibold text-white hover:bg-brand-dark"
          data-testid="access-button"
          rel="nofollow"
        >
          <KeyRound className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          {x.button}
        </a>
      ) : (
        <div className="space-y-4">
          <p className="text-[15px] text-graphite-600">{x.invalid}</p>
          <a href="/entrar" className="inline-flex h-11 items-center rounded-lg bg-graphite px-5 text-sm font-medium text-white">{x.login}</a>
        </div>
      )}
    </AuthCard>
  );
}
