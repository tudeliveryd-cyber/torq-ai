import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PROTECTED = ["/painel", "/garagem", "/assistente", "/ajuda", "/conta", "/redefinir-senha", "/oficina", "/admin", "/comercial"];
const GUEST_ONLY = ["/entrar", "/cadastro", "/recuperar-senha", "/ingresar", "/registro", "/recuperar-contrasena"];

const APP_ONLY = [...PROTECTED, ...GUEST_ONLY, "/auth", "/acesso", "/v", "/minha-agenda"];
const PWA_FILES = ["/manifest.webmanifest", "/sw.js"];

/** Endereço da Araújo Tech (empresa) para o Painel Comercial, ex.: painel.araujotechsistemas.com. */
const ARAUJO_DOMAIN = "araujotechsistemas.com";
export const isAraujoHost = (host?: string | null) => Boolean(host && (host === ARAUJO_DOMAIN || host.endsWith(`.${ARAUJO_DOMAIN}`)));

const matches = (path: string, list: string[]) => list.some((p) => path === p || path.startsWith(`${p}/`));
const hostOf = (u?: string) => {
  try {
    return u ? new URL(u).host : null;
  } catch {
    return null;
  }
};

/**
 * Site institucional e sistema em endereços separados (ex.: torqai.com e app.torqai.com),
 * servidos pela mesma publicação. Só age quando NEXT_PUBLIC_APP_URL e NEXT_PUBLIC_SITE_URL
 * têm domínios diferentes.
 */
function splitDomains(request: NextRequest) {
  const appHost = hostOf(process.env.NEXT_PUBLIC_APP_URL);
  const siteHost = hostOf(process.env.NEXT_PUBLIC_SITE_URL);
  if (!appHost || !siteHost || appHost === siteHost) return null;
  const host = request.headers.get("host");
  const path = request.nextUrl.pathname;
  // O aplicativo instalável (PWA) pertence ao endereço do sistema: o site não oferece instalação
  if (host === siteHost && PWA_FILES.includes(path)) return new NextResponse(null, { status: 404 });
  if (host === siteHost && matches(path, APP_ONLY)) {
    const target = new URL(path + request.nextUrl.search, process.env.NEXT_PUBLIC_APP_URL);
    return NextResponse.redirect(target, 308);
  }
  if (host === appHost && path === "/") return NextResponse.redirect(new URL("/painel", request.url), 307);
  return null;
}

export async function middleware(request: NextRequest) {
  // No endereço da Araújo Tech a página inicial é o Painel Comercial
  const araujo = isAraujoHost(request.headers.get("host"));
  if (araujo && request.nextUrl.pathname === "/") return NextResponse.redirect(new URL("/comercial", request.url), 307);
  const split = araujo ? null : splitDomains(request);
  if (split) return split;
  if (PWA_FILES.includes(request.nextUrl.pathname)) return NextResponse.next();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const path = request.nextUrl.pathname;

  // Sem Supabase configurado: áreas privadas levam à tela de login, que explica a configuração.
  if (!url || !key) {
    if (matches(path, PROTECTED)) {
      return NextResponse.redirect(new URL(`/entrar?next=${encodeURIComponent(path)}`, request.url));
    }
    return NextResponse.next();
  }

  // Pré-carregamento de links (prefetch) do Next: não renova a sessão nem consulta o login aqui.
  // A página continua protegida (cada tela confere o usuário no servidor) e a navegação de verdade
  // passa por aqui normalmente. Evita uma consulta ao serviço de login por link visível (M11).
  if (request.headers.get("next-router-prefetch") === "1" || request.headers.get("purpose") === "prefetch") {
    return NextResponse.next();
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });

  // Renova a sessão e valida o usuário.
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  // Sessão encerrada porque a conta entrou em outro aparelho (uma sessão por conta): havia login
  // neste navegador, mas o serviço de login não reconhece mais a sessão.
  const hadSession = request.cookies.getAll().some((c) => c.name.startsWith("sb-") && c.name.includes("-auth-token"));
  // (o cliente do Supabase descarta a sessão recusada e devolve "sessão ausente"; sair pelo botão
  // apaga os cookies, então esse caso não mostra o aviso)
  const endedElsewhere = !user && hadSession && Boolean(authError);

  const redirectTo = (target: string) => {
    const res = NextResponse.redirect(new URL(target, request.url));
    response.cookies.getAll().forEach((c) => res.cookies.set(c));
    return res;
  };

  if (!user && matches(path, PROTECTED)) {
    return redirectTo(`/entrar?next=${encodeURIComponent(path + request.nextUrl.search)}${endedElsewhere ? "&sessao=encerrada" : ""}`);
  }
  if (user && matches(path, GUEST_ONLY)) {
    return redirectTo(araujo ? "/comercial" : "/painel");
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.png|apple-icon.png|images/|icons/|brand/|api/|offline.html|robots.txt|sitemap.xml|opengraph-image).*)"],
};
