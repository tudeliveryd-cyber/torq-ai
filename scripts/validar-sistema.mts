/**
 * Validação REAL do sistema em funcionamento: aplicação + Supabase + OpenAI.
 *
 * Uso (com o sistema rodando, ex.: npm run dev em outro terminal):
 *   npm run validar-sistema                       conversa real e conferência no Supabase
 *   npm run validar-sistema -- --esperar-falha-ia  confere como o sistema trata uma falha da IA
 *   npm run validar-sistema -- --manter            não apaga a conversa de teste no final
 *
 * Variáveis (no .env.local):
 *   TORQ_TESTE_EMAIL / TORQ_TESTE_SENHA  conta de teste já cadastrada e confirmada no sistema
 *   TORQ_APP_URL                         endereço do sistema (padrão: http://localhost:3000)
 *
 * Consome 1 consulta do plano da conta de teste. Não usa nenhuma chave secreta do Supabase:
 * entra com a conta de teste, como um usuário comum, então o RLS também é verificado.
 */
import { createServerClient } from "@supabase/ssr";
import { Relatorio, carregarEnv, segundos } from "./lib/comum.mts";

carregarEnv();

const args = new Set(process.argv.slice(2));
const esperarFalha = args.has("--esperar-falha-ia");
const manter = args.has("--manter");

const APP = (process.env.TORQ_APP_URL || "http://localhost:3000").replace(/\/$/, "");
const URL_SB = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const KEY_SB = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const EMAIL = process.env.TORQ_TESTE_EMAIL ?? "";
const SENHA = process.env.TORQ_TESTE_SENHA ?? "";

const r = new Relatorio();
console.log(`\nTORQ AI — validação do sistema em ${APP}${esperarFalha ? " (modo: falha da IA esperada)" : ""}\n`);

const faltando = [
  !URL_SB && "NEXT_PUBLIC_SUPABASE_URL",
  !KEY_SB && "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  !EMAIL && "TORQ_TESTE_EMAIL",
  !SENHA && "TORQ_TESTE_SENHA",
].filter(Boolean);
if (faltando.length) {
  r.add("Variáveis de ambiente", false, `Faltando no .env.local: ${faltando.join(", ")}. Veja docs/GUIA-CONFIGURACAO.md, seção "Validação".`);
  r.resumo();
  process.exit(1);
}

// Sessão do usuário de teste, no mesmo formato de cookies que o sistema usa
const jar = new Map<string, string>();
const supabase = createServerClient(URL_SB, KEY_SB, {
  cookies: {
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    setAll: (list) => list.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
  },
});
const cookieHeader = () => [...jar].map(([k, v]) => `${k}=${v}`).join("; ");

const post = (path: string, body: unknown, auth = true) =>
  fetch(`${APP}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(auth ? { Cookie: cookieHeader() } : {}) },
    body: JSON.stringify(body),
  });

async function contar(tabela: string, filtro?: (q: any) => any) {
  let q = supabase.from(tabela).select("id", { count: "exact", head: true });
  if (filtro) q = filtro(q);
  const { count, error } = await q;
  if (error) throw new Error(`${tabela}: ${error.message}`);
  return count ?? 0;
}

// 1. Sistema no ar
try {
  const res = await fetch(APP, { redirect: "manual" });
  r.add("Sistema respondendo", res.status < 500, `HTTP ${res.status}`);
} catch {
  r.add("Sistema respondendo", false, `Não foi possível acessar ${APP}. Inicie com "npm run dev" ou confira TORQ_APP_URL.`);
  r.resumo();
  process.exit(1);
}

// 2. Login da conta de teste
const { data: login, error: loginError } = await supabase.auth.signInWithPassword({ email: EMAIL, password: SENHA });
if (loginError || !login.user) {
  r.add("Login da conta de teste no Supabase", false, `${loginError?.message ?? "sem usuário"}. Cadastre a conta pelo sistema e confirme o e-mail.`);
  r.resumo();
  process.exit(1);
}
r.add("Login da conta de teste no Supabase", true, EMAIL);
const userId = login.user.id;

// 3. Segurança e validação da API (nenhuma destas chama a OpenAI)
{
  const sem = await post("/api/assistant", { message: "teste" }, false);
  r.add("API recusa acesso sem login (401)", sem.status === 401, `HTTP ${sem.status}`);
  const invalido = await post("/api/assistant", { message: "" });
  r.add("API recusa mensagem vazia (400)", invalido.status === 400, `HTTP ${invalido.status}`);
  const longo = await post("/api/assistant", { message: "x".repeat(4100) });
  r.add("API recusa mensagem longa demais (400 too_long)", longo.status === 400 && (await longo.json()).error === "too_long", `HTTP ${longo.status}`);
  const alheia = await post("/api/assistant", { conversationId: "00000000-0000-4000-8000-000000000000", message: "teste" });
  r.add("API não abre conversa inexistente/alheia (404)", alheia.status === 404, `HTTP ${alheia.status}`);
}

// 3.1 Etapa 5: planos, administração, publicação e dados pessoais (não chamam a OpenAI)
{
  const saude = await fetch(`${APP}/api/health`).then(async (x) => ({ status: x.status, body: await x.json().catch(() => null) }));
  r.add("Verificação de saúde (/api/health)", saude.status === 200 && saude.body?.checks?.database === "ok", `HTTP ${saude.status} ${JSON.stringify(saude.body?.checks ?? {})}`);
  const { data: planos, error: ePlanos } = await supabase.from("plans").select("id").order("sort_order");
  const ids = (planos ?? []).map((p: { id: string }) => p.id).join(",");
  r.add("Migração da Etapa 5 aplicada (planos FREE, PLUS, PRO, BUSINESS)", !ePlanos && ids === "free,plus,pro,business", ePlanos?.message ?? ids);
  const { error: eCob } = await supabase.from("billing_settings").select("grace_days").eq("id", 1).maybeSingle();
  r.add("Configurações de cobrança legíveis", !eCob, eCob?.message ?? "ok");
  const { data: admin } = await supabase.rpc("is_admin");
  const painel = await fetch(`${APP}/admin`, { headers: { Cookie: cookieHeader() }, redirect: "manual" });
  r.add(
    admin ? "Conta de teste é administradora: /admin abre" : "Painel /admin bloqueado para conta comum (404)",
    admin ? painel.status === 200 : painel.status === 404,
    `HTTP ${painel.status}`,
  );
  const pagina = await fetch(APP);
  const csp = pagina.headers.get("content-security-policy") ?? "";
  r.add("Cabeçalhos de segurança (CSP e nosniff)", csp.includes("default-src 'self'") && pagina.headers.get("x-content-type-options") === "nosniff", csp ? "presentes" : "CSP ausente");
  const manifesto = await fetch(`${APP}/manifest.webmanifest`);
  r.add("Aplicativo instalável (manifest)", manifesto.status === 200, `HTTP ${manifesto.status}`);
  const exp = await fetch(`${APP}/api/conta/exportar`, { headers: { Cookie: cookieHeader() } });
  const dados = exp.ok ? await exp.json().catch(() => null) : null;
  r.add("Exportação dos dados pessoais", exp.status === 200 && dados?.account?.email === EMAIL, `HTTP ${exp.status}`);
  const contato = await fetch(`${APP}/contato`);
  r.add("Página de contato publicada", contato.status === 200, `HTTP ${contato.status}`);
}

// 4. Conversa real
const inicioMes = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)).toISOString();
const usoAntes = await contar("usage_events", (q) => q.gte("created_at", inicioMes));
const conversasAntes = await contar("conversations");
const mensagem = "Validação do TORQ AI: no meu carro apareceu o código P0420. O que significa?";

const t0 = Date.now();
const res = await post("/api/assistant", { message: mensagem, vehicleId: null });
const conversationId = res.headers.get("X-Conversation-Id");

if (esperarFalha) {
  // Com a IA indisponível, o sistema deve devolver um erro claro e não gravar nada
  const corpo = await res.text();
  let codigo = "";
  try {
    codigo = JSON.parse(corpo).error;
  } catch {
    /* corpo não é JSON */
  }
  const erroClaro = !res.ok && ["service_unavailable", "upstream_error"].includes(codigo);
  r.add("Falha da IA apresentada como erro (sem resposta inventada)", erroClaro, `HTTP ${res.status} · corpo: ${corpo.slice(0, 120) || "(vazio)"}`);
  r.add("Nenhuma conversa órfã gravada", (await contar("conversations")) === conversasAntes);
  r.add("Nenhuma consulta descontada do plano", (await contar("usage_events", (q) => q.gte("created_at", inicioMes))) === usoAntes);
  console.log('\n         Lembrete: volte a chave correta no .env.local e reinicie o sistema.');
  r.resumo();
  process.exit(r.falhas ? 1 : 0);
}

if (!res.ok || !res.body) {
  const corpo = await res.text();
  r.add("Resposta do assistente", false, `HTTP ${res.status} · ${corpo.slice(0, 200)}\nVeja o log do servidor (terminal do npm run dev): ele mostra a causa exata e como corrigir.`);
  r.resumo();
  process.exit(1);
}

let texto = "";
let primeiro = 0;
const reader = res.body.getReader();
const dec = new TextDecoder();
for (;;) {
  const { done, value } = await reader.read();
  if (done) break;
  if (!primeiro) primeiro = Date.now() - t0;
  texto += dec.decode(value, { stream: true });
}
r.add(
  "Resposta do assistente (OpenAI real, streaming)",
  texto.trim().length > 20 && !/\[TESTE\]|RESPOSTA DE TESTE/.test(texto),
  `primeiro trecho em ${segundos(primeiro)}, total ${segundos(Date.now() - t0)}\n--- início da resposta ---\n${texto.slice(0, 400)}${texto.length > 400 ? "..." : ""}`,
);
r.add("Resposta explica o P0420 (catalisador)", /catalis/i.test(texto), "", true);

// 5. Conferência no Supabase (lendo como o próprio usuário, via RLS)
await new Promise((ok) => setTimeout(ok, 800));
const { data: conv } = await supabase.from("conversations").select("*").eq("id", conversationId ?? "").maybeSingle();
r.add("Conversa salva no Supabase", !!conv && conv.user_id === userId, conv ? `id ${conv.id} · título "${conv.title}"` : "não encontrada");

const { data: msgs } = await supabase
  .from("messages")
  .select("role, content, obd_codes, model")
  .eq("conversation_id", conversationId ?? "")
  .order("created_at", { ascending: true });
const papeis = (msgs ?? []).map((m) => m.role).join(",");
r.add("Mensagens salvas na ordem (usuário, assistente)", papeis === "user,assistant", papeis || "(nenhuma)");
r.add("Texto do usuário salvo sem alteração", msgs?.[0]?.content === mensagem);
r.add("Resposta salva igual à exibida", msgs?.[1]?.content === texto.trim(), msgs?.[1] ? `modelo registrado: ${msgs[1].model}` : "");
r.add("Código OBD2 registrado na mensagem", !!msgs?.[0]?.obd_codes?.includes("P0420"));
const usoDepois = await contar("usage_events", (q) => q.gte("created_at", inicioMes));
r.add("Consulta contabilizada no plano (+1)", usoDepois === usoAntes + 1, `${usoAntes} → ${usoDepois}`);

// 6. Ficha de diagnóstico
const t1 = Date.now();
const diag = await post("/api/assistant/diagnosis", { conversationId });
const diagJson = (await diag.json()) as { diagnosis?: { status: string; codes: { code: string; reference?: string | null }[] }; error?: string };
r.add(
  "Ficha de diagnóstico gerada",
  diag.ok && !!diagJson.diagnosis,
  diag.ok ? `status: ${diagJson.diagnosis?.status} · ${segundos(Date.now() - t1)}` : `HTTP ${diag.status} · ${diagJson.error}`,
);
const { data: convDiag } = await supabase.from("conversations").select("diagnosis, diagnosis_model, diagnosis_at").eq("id", conversationId ?? "").maybeSingle();
r.add("Ficha salva no Supabase", !!convDiag?.diagnosis, convDiag?.diagnosis_model ? `modelo: ${convDiag.diagnosis_model}` : "");
r.add(
  "Ficha traz P0420 com definição SAE",
  !!diagJson.diagnosis?.codes.some((c) => c.code === "P0420" && c.reference),
  "",
  true,
);
const diag2 = await post("/api/assistant/diagnosis", { conversationId });
r.add("Ficha não é gerada de novo sem mensagens novas (sem custo extra)", diag2.ok && (await diag2.json()).cached === true);
r.add("Ficha não desconta consulta", (await contar("usage_events", (q) => q.gte("created_at", inicioMes))) === usoDepois);

// 7. Limpeza
if (!manter && conversationId) {
  await supabase.from("conversations").delete().eq("id", conversationId);
  const restante = await contar("messages", (q) => q.eq("conversation_id", conversationId));
  r.add("Conversa de teste removida (com as mensagens)", restante === 0);
} else if (conversationId) {
  console.log(`\n         Conversa mantida: ${APP}/assistente/${conversationId}`);
}

await supabase.auth.signOut();
r.resumo();
process.exit(r.falhas ? 1 : 0);
