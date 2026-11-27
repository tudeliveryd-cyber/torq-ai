// Verifica a separação entre site institucional e sistema (subdomínio) feita pelo middleware.
// Uso: npx tsx tests/unit/dominios.test.mts
process.env.NEXT_PUBLIC_SITE_URL = "https://torqai.com";
process.env.NEXT_PUBLIC_APP_URL = "https://app.torqai.com";
process.env.NEXT_PUBLIC_SUPABASE_URL = "";

const { NextRequest } = await import("next/server");
const { middleware } = await import("../../middleware");

let ok = 0;
let total = 0;
async function expectRoute(url: string, status: number | null, location?: string) {
  total++;
  const u = new URL(url);
  const res = await middleware(new NextRequest(url, { headers: { host: u.host } }));
  const loc = res.headers.get("location");
  const pass = status === null ? !loc && res.status === 200 : res.status === status && (loc ?? undefined) === location;
  if (pass) ok++;
  console.log(`${pass ? "PASS" : "FAIL"} ${url} -> ${res.status} ${loc ?? ""}`);
}

await expectRoute("https://torqai.com/painel", 308, "https://app.torqai.com/painel");
await expectRoute("https://torqai.com/cadastro?plano=plus&periodo=mensal", 308, "https://app.torqai.com/cadastro?plano=plus&periodo=mensal");
await expectRoute("https://torqai.com/entrar", 308, "https://app.torqai.com/entrar");
await expectRoute("https://torqai.com/auth/callback?code=x", 308, "https://app.torqai.com/auth/callback?code=x");
await expectRoute("https://torqai.com/", null);
await expectRoute("https://torqai.com/termos", null);
await expectRoute("https://torqai.com/contato", null);
await expectRoute("https://app.torqai.com/", 307, "https://app.torqai.com/painel");
await expectRoute("https://app.torqai.com/termos", null);
await expectRoute("https://torqai.com/manifest.webmanifest", 404);
await expectRoute("https://torqai.com/sw.js", 404);
await expectRoute("https://app.torqai.com/manifest.webmanifest", null);
console.log(`\n${ok}/${total} testes passaram`);
process.exit(ok === total ? 0 : 1);
