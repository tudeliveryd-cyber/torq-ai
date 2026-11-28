import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/validations/auth";
import { RECOVERY_COOKIE, RECOVERY_TTL_SECONDS, recoveryToken } from "@/lib/password-recovery";

/**
 * Recebe os links de confirmação de e-mail, recuperação de senha e login com Google.
 * Suporta os dois formatos do Supabase: ?code= (PKCE) e ?token_hash=&type=.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const next = safeNext(searchParams.get("next"));
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;

  const supabase = await createClient();

  // Link de recuperação de senha: marca a sessão para permitir definir a nova senha sem a atual
  const done = async () => {
    const res = NextResponse.redirect(new URL(next, request.url));
    if (next === "/redefinir-senha" || type === "recovery") {
      const { data } = await supabase.auth.getUser();
      if (data.user) {
        res.cookies.set(RECOVERY_COOKIE, recoveryToken(data.user.id), {
          httpOnly: true,
          secure: request.nextUrl.protocol === "https:",
          sameSite: "lax",
          path: "/",
          maxAge: RECOVERY_TTL_SECONDS,
        });
      }
    }
    return res;
  };

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return done();
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (!error) return done();
  }

  return NextResponse.redirect(new URL("/entrar?erro=link", request.url));
}
