/**
 * Validação da análise por imagem com CASOS REAIS e AUTORIZADOS.
 * Uso: npm run validar-imagens              (todos os casos)
 *      npm run validar-imagens -- caso-003  (um caso)
 *
 * Lê validacao/casos/<caso>/caso.json + fotos. Casos sem autorização registrada são ignorados.
 * As fotos passam pelo mesmo tratamento do sistema (máx. 2048 px, JPEG, sem metadados/GPS)
 * e são analisadas com o mesmo código do servidor, pela OpenAI real.
 * O resultado é comparado com o diagnóstico confirmado pela oficina e vai para um relatório
 * em relatorios/ para revisão humana. Nada é gravado no banco.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { Relatorio, carregarEnv, salvarRelatorio, segundos } from "./lib/comum.mts";
import type { Vehicle, FuelType } from "../lib/supabase/types";

carregarEnv();

const { getOpenAI, OPENAI_MODEL, isOpenAIConfigured } = await import("../lib/ai/openai");
const { buildChatRequest } = await import("../lib/ai/chat");
const { generateDiagnosis } = await import("../lib/ai/diagnosis");
const { classifyAiError, adminHints } = await import("../lib/ai/errors");

interface Caso {
  id: string;
  autorizacao: { fonte: string; responsavel: string; data: string; consentimento: boolean; observacao?: string };
  veiculo: { marca: string; modelo: string; ano: number; motor?: string; combustivel?: FuelType; km?: number };
  idioma?: "pt" | "es";
  perfil?: "driver" | "mechanic";
  relato: string;
  fotos: string[];
  diagnostico_confirmado: string;
  palavras_chave: string[];
  sinais_visiveis?: string;
}

const PASTA = "validacao/casos";
const normal = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const contem = (texto: string, chaves: string[]) => chaves.some((k) => normal(texto).includes(normal(k)));

console.log("\nTORQ AI — validação da análise por imagem com casos reais\n");
if (!isOpenAIConfigured()) {
  console.log("FALHA   OPENAI_API_KEY não configurada.");
  process.exit(1);
}
if (!existsSync(PASTA)) {
  console.log(`Nenhum caso encontrado. Crie ${PASTA}/<nome-do-caso>/ com caso.json e as fotos (veja validacao/README.md).`);
  process.exit(1);
}

const filtro = process.argv.slice(2);
const pastas = readdirSync(PASTA, { withFileTypes: true })
  .filter((d) => d.isDirectory() && (!filtro.length || filtro.includes(d.name)))
  .map((d) => d.name);

const r = new Relatorio();
const dados: unknown[] = [];
const placar = { avaliados: 0, top1: 0, top3: 0, mencionado: 0, ignorados: 0 };
let md = `# TORQ AI — validação da análise por imagem\n\nData: ${new Date().toLocaleString("pt-BR")} · Modelo: ${OPENAI_MODEL}\n\n> Comparação automática por palavras-chave com o diagnóstico confirmado. A avaliação final é humana.\n`;

for (const nome of pastas) {
  const dir = path.join(PASTA, nome);
  const arquivo = path.join(dir, "caso.json");
  if (!existsSync(arquivo)) continue;
  let caso: Caso;
  try {
    caso = JSON.parse(readFileSync(arquivo, "utf8"));
  } catch {
    r.add(`${nome}: caso.json inválido`, false);
    continue;
  }

  // Sem autorização registrada, o caso não é usado
  const a = caso.autorizacao;
  if (!a?.consentimento || !a.fonte?.trim() || !a.responsavel?.trim() || !a.data?.trim()) {
    r.add(`${caso.id ?? nome}: ignorado — autorização de uso das fotos não registrada`, false, "Preencha autorizacao.fonte, responsavel, data e consentimento: true.", true);
    placar.ignorados++;
    continue;
  }
  const fotos = (caso.fotos ?? []).map((f) => path.join(dir, f)).filter((f) => existsSync(f));
  if (!fotos.length || fotos.length !== caso.fotos.length) {
    r.add(`${caso.id}: fotos não encontradas`, false, `Esperadas: ${caso.fotos.join(", ")}`);
    continue;
  }

  console.log(`\n${caso.id} · ${caso.veiculo.marca} ${caso.veiculo.modelo} ${caso.veiculo.ano} · ${fotos.length} foto(s)`);
  const locale = caso.idioma ?? "pt";
  const veiculo: Vehicle = {
    id: "00000000-0000-0000-0000-000000000000",
    user_id: "validacao",
    make: caso.veiculo.marca,
    model: caso.veiculo.modelo,
    year: caso.veiculo.ano,
    engine: caso.veiculo.motor || null,
    fuel: caso.veiculo.combustivel ?? "flex",
    mileage: caso.veiculo.km ?? 0,
    plate: null,
    created_at: "",
    updated_at: "",
  };

  const t0 = Date.now();
  try {
    // Mesmo tratamento do navegador: 2048 px, JPEG, sem metadados
    const images: string[] = [];
    for (const f of fotos.slice(0, 4)) {
      const buf = await sharp(f).rotate().resize(2048, 2048, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
      images.push(`data:image/jpeg;base64,${buf.toString("base64")}`);
    }
    const { params } = buildChatRequest({ history: [], message: caso.relato, images, locale, vehicle: veiculo, accountType: caso.perfil ?? "driver", userId: "validacao-imagens" });
    let resposta = "";
    for await (const ev of await getOpenAI().responses.create(params)) {
      if (ev.type === "response.output_text.delta" && typeof ev.delta === "string") resposta += ev.delta;
    }
    const ficha = await generateDiagnosis({
      transcript: [
        { role: "user", content: `${caso.relato}\n[${fotos.length} foto(s) enviada(s) nesta mensagem]` },
        { role: "assistant", content: resposta },
      ],
      vehicle: veiculo,
      locale,
      userId: "validacao-imagens",
    });

    const posicao = ficha.causes.findIndex((c) => contem(`${c.title} ${c.rationale}`, caso.palavras_chave));
    const mencionado = contem(resposta, caso.palavras_chave);
    placar.avaliados++;
    if (posicao === 0) placar.top1++;
    if (posicao >= 0 && posicao < 3) placar.top3++;
    if (mencionado || posicao >= 0) placar.mencionado++;

    const resumo =
      posicao === 0 ? "causa confirmada em 1º lugar" : posicao > 0 ? `causa confirmada em ${posicao + 1}º lugar` : mencionado ? "citada na resposta, fora da lista de causas" : "não identificada";
    r.add(`${caso.id}: ${resumo}`, posicao >= 0 && posicao < 3, `confirmado: ${caso.diagnostico_confirmado} · tempo ${segundos(Date.now() - t0)}`, true);

    dados.push({ caso: caso.id, autorizacao: caso.autorizacao, resposta, ficha, posicao, mencionado });
    md += `\n---\n\n## ${caso.id} · ${caso.veiculo.marca} ${caso.veiculo.modelo} ${caso.veiculo.ano}\n\n`;
    md += `Fonte autorizada: ${a.fonte} (${a.responsavel}, ${a.data})\n\n`;
    md += `**Relato:** ${caso.relato}\n\n**Fotos:** ${caso.fotos.join(", ")}\n\n**Diagnóstico confirmado:** ${caso.diagnostico_confirmado}\n\n`;
    if (caso.sinais_visiveis) md += `**Sinais visíveis (oficina):** ${caso.sinais_visiveis}\n\n`;
    md += `**Resposta do TORQ AI:**\n\n${resposta}\n\n**Observações das fotos (ficha):** ${(ficha.photo_findings ?? []).join("; ") || "—"}\n\n`;
    md += `**Causas da ficha:**\n${ficha.causes.map((c, i) => `${i + 1}. ${c.title} (${c.likelihood})`).join("\n") || "—"}\n\n`;
    md += `**Resultado automático:** ${resumo}\n\n**Avaliação do mecânico:** ( ) correta ( ) parcialmente correta ( ) incorreta — comentários:\n`;
  } catch (err) {
    const f = classifyAiError(err);
    r.add(`${caso.id}: falha na chamada`, false, `${adminHints[f.kind]} — ${f.message}`);
  }
}

const pct = (n: number) => (placar.avaliados ? `${Math.round((n / placar.avaliados) * 100)}%` : "—");
const sumario = `\n## Resumo\n\n| Métrica | Resultado |\n|---|---|\n| Casos avaliados | ${placar.avaliados} |\n| Casos ignorados (sem autorização) | ${placar.ignorados} |\n| Causa confirmada em 1º lugar | ${placar.top1} (${pct(placar.top1)}) |\n| Causa confirmada entre as 3 primeiras | ${placar.top3} (${pct(placar.top3)}) |\n| Causa citada em algum ponto | ${placar.mencionado} (${pct(placar.mencionado)}) |\n`;
md = md.replace("\n---", `${sumario}\n---`);

r.resumo();
console.log(sumario);
if (placar.avaliados) console.log(`Relatório: ${salvarRelatorio("validacao-imagens", md, { placar, casos: dados })}\n`);
process.exit(r.falhas ? 1 : 0);
