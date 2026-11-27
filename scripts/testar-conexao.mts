/**
 * Teste REAL de conexão com a OpenAI.
 * Uso: npm run testar-conexao
 *
 * Confere a chave, o acesso aos modelos configurados, uma resposta simples
 * e o streaming, usando o mesmo cliente do servidor. Custo: frações de centavo.
 */
import { Relatorio, carregarEnv, mascarar, segundos } from "./lib/comum.mts";

carregarEnv();

const { getOpenAI, OPENAI_MODEL, DIAGNOSIS_MODEL, TRANSCRIBE_MODEL, REASONING_EFFORT, safetyId } = await import("../lib/ai/openai");
const { toFile } = await import("openai");
const { existsSync, readdirSync, readFileSync } = await import("node:fs");
const { classifyAiError, adminHints } = await import("../lib/ai/errors");

const r = new Relatorio();
const falhaDetalhe = (err: unknown) => {
  const f = classifyAiError(err);
  return `${adminHints[f.kind]}\nTipo: ${f.kind}${f.status ? ` · HTTP ${f.status}` : ""}${f.code ? ` · ${f.code}` : ""}\nMensagem da OpenAI: ${f.message}`;
};

console.log("\nTORQ AI — teste de conexão com a OpenAI\n");

// 1. Variáveis de ambiente
const key = process.env.OPENAI_API_KEY;
if (!key) {
  r.add("OPENAI_API_KEY configurada", false, "Variável ausente. Crie o arquivo .env.local a partir do .env.example (veja docs/GUIA-CONFIGURACAO.md).");
  r.resumo();
  process.exit(1);
}
const keyIssues: string[] = [];
if (/\s/.test(key)) keyIssues.push("contém espaços ou quebra de linha");
if (/^["']|["']$/.test(key)) keyIssues.push("está entre aspas");
if (!key.startsWith("sk-")) keyIssues.push('não começa com "sk-"');
r.add("OPENAI_API_KEY configurada", keyIssues.length === 0, `Chave: ${mascarar(key)}${keyIssues.length ? `\nProblemas: ${keyIssues.join(", ")}` : ""}`);
if (process.env.OPENAI_BASE_URL) {
  r.add("Endereço da API", false, `OPENAI_BASE_URL está definido (${process.env.OPENAI_BASE_URL}). Remova esta variável para usar a OpenAI real.`, true);
}
console.log(`         Modelo do chat: ${OPENAI_MODEL} · raciocínio: ${REASONING_EFFORT} · modelo da ficha: ${DIAGNOSIS_MODEL}\n`);

const client = getOpenAI();

// 2. Acesso aos modelos
for (const model of new Set([OPENAI_MODEL, DIAGNOSIS_MODEL, TRANSCRIBE_MODEL])) {
  try {
    const m = await client.models.retrieve(model);
    r.add(`Acesso ao modelo ${model}`, true, `Disponível para esta conta (dono: ${m.owned_by}).`);
  } catch (err) {
    r.add(`Acesso ao modelo ${model}`, false, falhaDetalhe(err));
  }
}

// 3. Resposta simples
try {
  const t0 = Date.now();
  const resp = await client.responses.create({
    model: OPENAI_MODEL,
    input: "Responda somente com a palavra OK.",
    reasoning: { effort: REASONING_EFFORT },
    max_output_tokens: 500,
    store: false,
    safety_identifier: safetyId("teste-conexao"),
  });
  const ok = resp.status === "completed" && /ok/i.test(resp.output_text);
  r.add(
    "Resposta simples",
    ok,
    `Resposta: "${resp.output_text.trim().slice(0, 80)}" em ${segundos(Date.now() - t0)} · tokens: ${resp.usage?.input_tokens ?? "?"} entrada / ${resp.usage?.output_tokens ?? "?"} saída · status: ${resp.status}`,
  );
} catch (err) {
  r.add("Resposta simples", false, falhaDetalhe(err));
}

// 4. Streaming (como o chat usa)
try {
  const t0 = Date.now();
  let first = 0;
  let chunks = 0;
  let text = "";
  const stream = await client.responses.create({
    model: OPENAI_MODEL,
    input: "Liste três itens de manutenção preventiva de um carro, em uma linha cada.",
    reasoning: { effort: REASONING_EFFORT },
    max_output_tokens: 1500,
    store: false,
    stream: true,
    safety_identifier: safetyId("teste-conexao"),
  });
  for await (const ev of stream) {
    if (ev.type === "response.output_text.delta" && typeof ev.delta === "string") {
      if (!first) first = Date.now() - t0;
      chunks++;
      text += ev.delta;
    }
  }
  r.add("Streaming", chunks > 1 && text.length > 0, `${chunks} trechos recebidos · primeiro em ${segundos(first)} · total ${segundos(Date.now() - t0)}`);
} catch (err) {
  r.add("Streaming", false, falhaDetalhe(err));
}

// 5. Ditado por voz (opcional: precisa de uma gravação sua)
const amostra = existsSync("validacao")
  ? readdirSync("validacao").find((f) => /^audio-teste\.(m4a|mp3|wav|webm|ogg|mp4)$/i.test(f))
  : undefined;
if (!amostra) {
  r.add(
    "Transcrição do ditado",
    false,
    'Para testar: grave no celular uma frase como "o motor falha quando acelero com o carro frio", salve como validacao/audio-teste.m4a e rode de novo.',
    true,
  );
} else {
  try {
    const t0 = Date.now();
    const bytes = readFileSync(`validacao/${amostra}`);
    const ext = amostra.split(".").pop()!.toLowerCase();
    const mime = ext === "m4a" || ext === "mp4" ? "audio/mp4" : ext === "mp3" ? "audio/mpeg" : `audio/${ext}`;
    const req = { model: TRANSCRIBE_MODEL, file: await toFile(bytes, amostra, { type: mime }) };
    const res = await getOpenAI().audio.transcriptions.create(req, { body: { ...req, languages: ["pt", "es"] } });
    const text = (typeof res === "string" ? res : (res as { text?: string }).text ?? "").trim();
    r.add("Transcrição do ditado", text.length > 0, `"${text.slice(0, 160)}" · ${segundos(Date.now() - t0)}`);
  } catch (err) {
    r.add("Transcrição do ditado", false, falhaDetalhe(err));
  }
}

r.resumo();
process.exit(r.falhas ? 1 : 0);
