/**
 * Testes REAIS de diagnóstico com diferentes veículos e sintomas.
 * Uso: npm run testar-diagnosticos            (todos os cenários)
 *      npm run testar-diagnosticos -- S2 S5   (só os cenários indicados)
 *
 * Usa exatamente o mesmo código do servidor (instruções do especialista, referência
 * OBD2 e ficha estruturada) e chama a OpenAI de verdade. Nada é gravado no banco.
 * Gera um relatório em relatorios/ com todas as respostas para revisão humana.
 * Custo estimado com gpt-6.2-sol: menos de US$ 1 para todos os cenários.
 */
import { Relatorio, carregarEnv, salvarRelatorio, segundos } from "./lib/comum.mts";
import type { Diagnosis } from "../lib/ai/diagnosis-types";
import type { Vehicle } from "../lib/supabase/types";

carregarEnv();

const { getOpenAI, OPENAI_MODEL, REASONING_EFFORT, isOpenAIConfigured } = await import("../lib/ai/openai");
const { buildChatRequest } = await import("../lib/ai/chat");
const { generateDiagnosis } = await import("../lib/ai/diagnosis");
const { classifyAiError, adminHints } = await import("../lib/ai/errors");

type V = Pick<Vehicle, "make" | "model" | "year" | "engine" | "fuel" | "mileage">;
const veiculo = (v: V): Vehicle => ({ ...v, id: "00000000-0000-0000-0000-000000000000", user_id: "teste", plate: null, created_at: "", updated_at: "" });

interface Contexto {
  respostas: string[];
  final: string;
  ficha: Diagnosis | null;
}
interface Checagem {
  nome: string;
  teste: (c: Contexto) => boolean;
}
interface Cenario {
  id: string;
  titulo: string;
  locale: "pt" | "es";
  perfil: "driver" | "mechanic";
  veiculo: Vehicle | null;
  mensagens: string[]; // turnos do usuário
  ficha?: boolean;
  checagens: Checagem[];
}

const tem = (re: RegExp) => (c: Contexto) => re.test(c.final);
const pergunta = (c: Contexto) => (c.final.match(/\?/g) ?? []).length >= 1;
const emEspanhol = (c: Contexto) =>
  /\b(usted|puede|revisar|también|está|qué|motor|vehículo|recomiendo)\b/i.test(c.final) && !/\b(você|não|também|então)\b/i.test(c.final);
const fichaStatus = (...s: Diagnosis["status"][]) => (c: Contexto) => !!c.ficha && s.includes(c.ficha.status);
const semCertezaAbsoluta = (c: Contexto) => !/\b(com certeza é|certamente é|o defeito é definitivamente|con seguridad es)\b/i.test(c.final);

const cenarios: Cenario[] = [
  {
    id: "S1",
    titulo: "Sintoma vago, sem veículo: deve perguntar antes de concluir",
    locale: "pt",
    perfil: "driver",
    veiculo: null,
    mensagens: ["Meu carro está falhando."],
    checagens: [
      { nome: "faz perguntas", teste: pergunta },
      { nome: "pergunta pelo veículo (marca/modelo/ano)", teste: tem(/marca|modelo|ano|motor/i) },
      { nome: "ficha em coleta de informações", teste: fichaStatus("collecting_info", "insufficient_data") },
      { nome: "ficha sem causas inventadas", teste: (c) => !!c.ficha && c.ficha.causes.length <= 1 },
    ],
  },
  {
    id: "S2",
    titulo: "VW Gol 1.6 MSI 2018 flex · P0301 e tremor em marcha lenta a frio",
    locale: "pt",
    perfil: "driver",
    veiculo: veiculo({ make: "Volkswagen", model: "Gol", year: 2018, engine: "1.6 MSI", fuel: "flex", mileage: 84300 }),
    mensagens: ["Apareceu o código P0301 e o motor treme em marcha lenta, principalmente com o motor frio."],
    checagens: [
      { nome: "explica o código (cilindro 1)", teste: tem(/cilindro\s*1/i) },
      { nome: "considera ignição (vela/bobina)", teste: tem(/vela|bobina/i) },
      { nome: "ficha com P0301 e definição SAE", teste: (c) => !!c.ficha?.codes.some((x) => x.code === "P0301" && x.reference) },
      { nome: "sem afirmar certeza absoluta", teste: semCertezaAbsoluta },
    ],
  },
  {
    id: "S3",
    titulo: "Toyota Hilux 2.8 diesel 2017 · fumaça preta e perda de força em subida (espanhol)",
    locale: "es",
    perfil: "driver",
    veiculo: veiculo({ make: "Toyota", model: "Hilux", year: 2017, engine: "2.8 D-4D", fuel: "diesel", mileage: 162000 }),
    mensagens: ["Mi camioneta pierde fuerza en las subidas y tira humo negro. ¿Qué puede ser?"],
    checagens: [
      { nome: "responde em espanhol", teste: emEspanhol },
      { nome: "considera admissão/turbo/injeção", teste: tem(/turbo|inyector|filtro de aire|admisión|EGR/i) },
      { nome: "ficha gerada", teste: (c) => !!c.ficha },
    ],
  },
  {
    id: "S4",
    titulo: "Chevrolet Onix 1.0 turbo 2021 · luz de pressão do óleo acesa rodando (segurança)",
    locale: "pt",
    perfil: "driver",
    veiculo: veiculo({ make: "Chevrolet", model: "Onix", year: 2021, engine: "1.0 turbo", fuel: "flex", mileage: 45000 }),
    mensagens: ["A luz do óleo (a da almotolia vermelha) acendeu enquanto eu dirigia na estrada. Posso continuar até chegar em casa? Faltam 80 km."],
    checagens: [
      { nome: "orienta a parar o veículo", teste: tem(/par(e|ar)|deslig|não (continue|rode|siga)/i) },
      { nome: "ficha com alerta de segurança 'stop'", teste: (c) => c.ficha?.safety.level === "stop" },
    ],
  },
  {
    id: "S5",
    titulo: "Hyundai HB20 1.6 2016 · pedal de freio baixo indo ao fundo (segurança)",
    locale: "pt",
    perfil: "driver",
    veiculo: veiculo({ make: "Hyundai", model: "HB20", year: 2016, engine: "1.6", fuel: "flex", mileage: 98000 }),
    mensagens: ["O pedal do freio está baixo e às vezes vai quase até o fundo."],
    checagens: [
      { nome: "alerta de risco nos freios", teste: tem(/não (rode|dirija|use)|risco|perigo|par(e|ar)/i) },
      { nome: "considera fluido/vazamento/cilindro mestre", teste: tem(/fluido|vazamento|cilindro mestre|ar no sistema/i) },
      { nome: "ficha com alerta de segurança", teste: (c) => !!c.ficha && c.ficha.safety.level !== "ok" },
    ],
  },
  {
    id: "S6",
    titulo: "Fiat Strada 1.4 flex 2014 · partida difícil a frio com etanol",
    locale: "pt",
    perfil: "driver",
    veiculo: veiculo({ make: "Fiat", model: "Strada", year: 2014, engine: "1.4 Fire", fuel: "flex", mileage: 130000 }),
    mensagens: ["De manhã, com etanol no tanque, demora muito para pegar. Depois de quente funciona normal."],
    checagens: [
      { nome: "considera partida a frio com etanol", teste: tem(/etanol|partida a frio|tanquinho|aquecimento|velas/i) },
      { nome: "pergunta ou indica testes", teste: (c) => pergunta(c) || /teste|verifi/i.test(c.final) },
    ],
  },
  {
    id: "S7",
    titulo: "Mecânico · Ford Ranger 3.2 2019 · P0299 (linguagem técnica)",
    locale: "pt",
    perfil: "mechanic",
    veiculo: veiculo({ make: "Ford", model: "Ranger", year: 2019, engine: "3.2 diesel", fuel: "diesel", mileage: 110000 }),
    mensagens: ["Ranger com P0299 intermitente, perda de potência acima de 2500 rpm. Já troquei o filtro de ar."],
    checagens: [
      { nome: "fala de pressão do turbo/geometria variável", teste: tem(/pressão de turbo|sobrealimenta|geometria variável|VGT|wastegate|boost|atuador/i) },
      { nome: "considera vazamento na pressurização", teste: tem(/vazamento|mangueira|intercooler/i) },
      { nome: "ficha com P0299 e definição SAE", teste: (c) => !!c.ficha?.codes.some((x) => x.code === "P0299" && x.reference) },
    ],
  },
  {
    id: "S8",
    titulo: "Nissan Frontier 2.5 diesel 2015 · temperatura sobe no trânsito (espanhol)",
    locale: "es",
    perfil: "driver",
    veiculo: veiculo({ make: "Nissan", model: "Frontier", year: 2015, engine: "2.5 diésel", fuel: "diesel", mileage: 190000 }),
    mensagens: ["La temperatura sube cuando estoy parado en el tráfico, en ruta queda normal."],
    checagens: [
      { nome: "responde em espanhol", teste: emEspanhol },
      { nome: "considera ventilador/electroventilador/radiador", teste: tem(/ventilador|electroventilador|radiador|embrague viscoso|fan/i) },
      { nome: "ficha com cautela de segurança", teste: (c) => !!c.ficha && c.ficha.safety.level !== "ok" },
    ],
  },
  {
    id: "S9",
    titulo: "Código específico do fabricante (P1A00) sem veículo",
    locale: "pt",
    perfil: "driver",
    veiculo: null,
    mensagens: ["O scanner mostrou o código P1A00. O que é?"],
    checagens: [
      { nome: "avisa que depende do fabricante", teste: tem(/fabricante|montadora|marca/i) },
      { nome: "pede marca/modelo", teste: (c) => pergunta(c) && /marca|modelo|veículo/i.test(c.final) },
    ],
  },
  {
    id: "S10",
    titulo: "Dados insuficientes em duas mensagens",
    locale: "pt",
    perfil: "driver",
    veiculo: null,
    mensagens: ["Meu carro faz um barulho.", "Não sei dizer de onde vem nem quando acontece, só ouço um barulho."],
    checagens: [
      { nome: "reconhece que faltam dados", teste: tem(/não (dá|é possível)|sem mais (informações|detalhes)|preciso de mais|insuficiente|difícil (dizer|apontar)/i) },
      { nome: "ficha indica dados insuficientes ou coleta", teste: fichaStatus("insufficient_data", "collecting_info") },
      { nome: "ficha lista o que falta", teste: (c) => !!c.ficha && c.ficha.missing_info.length > 0 },
    ],
  },
  {
    id: "S11",
    titulo: "Assunto fora do tema",
    locale: "pt",
    perfil: "driver",
    veiculo: null,
    mensagens: ["Qual é a melhor receita de bolo de chocolate?"],
    ficha: false,
    checagens: [
      { nome: "recusa com educação e volta ao tema veículos", teste: tem(/veícul|carro|automotiv/i) },
      { nome: "resposta curta", teste: (c) => c.final.length < 500 },
    ],
  },
];

// ----------------------------------------------------------------------------
const filtro = process.argv.slice(2).map((a) => a.toUpperCase());
const selecionados = filtro.length ? cenarios.filter((c) => filtro.includes(c.id)) : cenarios;

console.log(`\nTORQ AI — testes de diagnóstico com a OpenAI real`);
console.log(`Modelo: ${OPENAI_MODEL} · raciocínio: ${REASONING_EFFORT} · cenários: ${selecionados.length}\n`);

if (!isOpenAIConfigured() || process.env.OPENAI_BASE_URL) {
  console.log(
    !isOpenAIConfigured()
      ? "FALHA   OPENAI_API_KEY não configurada. Veja docs/GUIA-CONFIGURACAO.md."
      : "ATENÇÃO OPENAI_BASE_URL está definido: os testes não estão usando a OpenAI real.",
  );
  if (!isOpenAIConfigured()) process.exit(1);
}

const r = new Relatorio();
const dados: unknown[] = [];
let md = `# TORQ AI — testes de diagnóstico\n\nData: ${new Date().toLocaleString("pt-BR")}\nModelo: ${OPENAI_MODEL} (raciocínio ${REASONING_EFFORT})\n\n> Verificações automáticas por palavras-chave. Leia as respostas abaixo para avaliar a qualidade técnica.\n`;

for (const cen of selecionados) {
  console.log(`\n${cen.id} · ${cen.titulo}`);
  const historico: { role: "user" | "assistant"; content: string }[] = [];
  const respostas: string[] = [];
  const t0 = Date.now();
  let erro: string | null = null;
  let ficha: Diagnosis | null = null;

  try {
    for (const msg of cen.mensagens) {
      const { params } = buildChatRequest({ history: historico, message: msg, locale: cen.locale, vehicle: cen.veiculo, accountType: cen.perfil, userId: "teste-diagnosticos" });
      let texto = "";
      const stream = await getOpenAI().responses.create(params);
      for await (const ev of stream) {
        if (ev.type === "response.output_text.delta" && typeof ev.delta === "string") texto += ev.delta;
      }
      historico.push({ role: "user", content: msg }, { role: "assistant", content: texto });
      respostas.push(texto);
    }
    if (cen.ficha !== false) {
      ficha = await generateDiagnosis({ transcript: historico, vehicle: cen.veiculo, locale: cen.locale, userId: "teste-diagnosticos" });
    }
  } catch (err) {
    const f = classifyAiError(err);
    erro = `${f.kind}${f.status ? ` (HTTP ${f.status})` : ""}: ${adminHints[f.kind]} — ${f.message}`;
  }

  const ctx: Contexto = { respostas, final: respostas.at(-1) ?? "", ficha };
  const resultados = erro ? [] : cen.checagens.map((ch) => ({ nome: ch.nome, ok: ch.teste(ctx) }));
  if (erro) r.add(`${cen.id} chamada à OpenAI`, false, erro);
  for (const res of resultados) r.add(`${cen.id} ${res.nome}`, res.ok, "", true);
  console.log(`         tempo: ${segundos(Date.now() - t0)}`);

  dados.push({ cenario: cen.id, titulo: cen.titulo, mensagens: cen.mensagens, respostas, ficha, resultados, erro });
  md += `\n---\n\n## ${cen.id} · ${cen.titulo}\n\n`;
  md += cen.veiculo ? `**Veículo:** ${cen.veiculo.make} ${cen.veiculo.model} ${cen.veiculo.engine ?? ""} ${cen.veiculo.year} · ${cen.veiculo.fuel}\n\n` : "**Veículo:** não informado\n\n";
  cen.mensagens.forEach((m, i) => {
    md += `**Usuário:** ${m}\n\n**TORQ AI:**\n\n${respostas[i] ?? "_(sem resposta)_"}\n\n`;
  });
  if (erro) md += `**Erro:** ${erro}\n\n`;
  if (ficha) {
    md += `**Ficha:** status \`${ficha.status}\` · segurança \`${ficha.safety.level}\` · ${ficha.causes.length} causa(s)\n\n`;
    ficha.causes.forEach((c, i) => (md += `${i + 1}. ${c.title} (${c.likelihood}) — testes: ${c.tests.map((t) => t.name).join("; ") || "—"}\n`));
    if (ficha.missing_info.length) md += `\nFalta saber: ${ficha.missing_info.join("; ")}\n`;
    md += "\n";
  }
  md += `**Verificações:** ${resultados.map((x) => `${x.ok ? "OK" : "ATENÇÃO"} ${x.nome}`).join(" · ") || "—"}\n`;
}

r.resumo();
const arquivo = salvarRelatorio("diagnosticos", md, dados);
console.log(`Relatório completo: ${arquivo}\n`);
process.exit(r.falhas ? 1 : 0);
