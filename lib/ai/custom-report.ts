import "server-only";
import { getOpenAI, OPENAI_MODEL, safetyId } from "@/lib/ai/openai";

/* Análise de projeto (Propostas Inteligentes, Painel Araújo Tech).
   A IA lê os documentos do cliente (PDF inteiro, com tabelas, desenhos e wireframes; Word; texto; fotos) e devolve:
   especificação, módulos e funcionalidades com horas (mín/rec/máx), composição por área, prazo, premissas e pendências.
   A IA NÃO dá preço: o sistema calcula os valores com os parâmetros da Araújo (custo da hora e margem). */

export const AREAS = ["design", "frontend", "backend", "database", "integrations", "ai", "infra", "tests", "deploy", "management"] as const;
export type Area = (typeof AREAS)[number];
export const AREA_LABEL: Record<Area, string> = {
  design: "Design e interface", frontend: "Frontend", backend: "Backend", database: "Banco de dados", integrations: "APIs e integrações",
  ai: "Inteligência artificial", infra: "Infraestrutura", tests: "Testes", deploy: "Implantação e treinamento", management: "Gestão do projeto",
};

export interface ReportFeature { name: string; hours_min: number; hours_rec: number; hours_max: number }
export interface ReportModule { name: string; description: string; complexity: "low" | "medium" | "high"; features: ReportFeature[] }
export interface CustomReport {
  // análise rodando em segundo plano (código do trabalho na OpenAI)
  _job?: string;
  _started?: string;
  // v2 (Propostas Inteligentes)
  project_name?: string;
  system_type?: string;
  intro_es?: string;
  tech_spec_es?: string;
  technologies?: string[];
  composition?: { area: Area; hours_min: number; hours_rec: number; hours_max: number; note: string }[];
  maintenance?: { recommended: boolean; hours_month: number; note: string };
  includes_es?: string;
  excludes_es?: string;
  assumptions?: string[];
  risks?: string[];
  days_min?: number;
  days_rec?: number;
  days_max?: number;
  justification?: string;
  sources?: string[];
  // comuns (v1 e v2)
  summary: string;
  goal: string;
  users: string[];
  modules: ({ name: string; description: string } & Partial<ReportModule>)[];
  screens: string[];
  integrations: string[];
  open_questions: string[];
  complexity: "low" | "medium" | "high";
  quote_items: { title: string; description: string; hours?: number }[];
}

const str = { type: "string" } as const;
const int = { type: "integer" } as const;
const list = { type: "array", items: str } as const;
const cx = { type: "string", enum: ["low", "medium", "high"] } as const;
const obj = (props: Record<string, unknown>) => ({ type: "object", additionalProperties: false, required: Object.keys(props), properties: props });
const schema = obj({
  project_name: str,
  system_type: str,
  summary: str,
  intro_es: str,
  goal: str,
  users: list,
  modules: { type: "array", items: obj({ name: str, description: str, complexity: cx, features: { type: "array", items: obj({ name: str, hours_min: int, hours_rec: int, hours_max: int }) } }) },
  composition: { type: "array", items: obj({ area: { type: "string", enum: [...AREAS] }, hours_min: int, hours_rec: int, hours_max: int, note: str }) },
  maintenance: obj({ recommended: { type: "boolean" }, hours_month: int, note: str }),
  technologies: list,
  integrations: list,
  screens: list,
  tech_spec_es: str,
  includes_es: str,
  excludes_es: str,
  assumptions: list,
  risks: list,
  open_questions: list,
  complexity: cx,
  days_min: int,
  days_rec: int,
  days_max: int,
  justification: str,
  sources: list,
});

export interface ReportInput {
  business: string;
  description: string;
  files: { name: string; kind: "pdf" | "text"; base64?: string; text?: string }[];
  images: { mime: string; base64: string }[];
  userId: string;
}

/** Monta o pedido à OpenAI (documentos, fotos, instruções e o formato da resposta). */
function reportRequest({ business, description, files, images, userId }: ReportInput) {
  const content: Record<string, unknown>[] = [];
  for (const f of files) {
    if (f.kind === "pdf" && f.base64) content.push({ type: "input_file", filename: f.name || "documento.pdf", file_data: `data:application/pdf;base64,${f.base64}` });
    else if (f.text) content.push({ type: "input_text", text: `Documento "${f.name}":\n${f.text.slice(0, 60000)}` });
  }
  for (const im of images.slice(0, 6)) content.push({ type: "input_image", image_url: `data:${im.mime};base64,${im.base64}`, detail: "auto" });
  content.push({
    type: "input_text",
    text: `Cliente: ${business}\n\nDescrição do pedido (escrita pela equipe):\n${description}${files.length ? `\n\nDocumentos anexos: ${files.map((f) => f.name).join(", ")}.` : ""}${images.length ? `\nFotos/desenhos anexos: ${Math.min(images.length, 6)}.` : ""}`,
  });
  return {
    model: OPENAI_MODEL,
    reasoning: { effort: "medium" },
    safety_identifier: safetyId(userId),
    max_output_tokens: 32000,
    instructions: `Você é o analista técnico e orçamentista da Araújo Tech Sistemas (Paraguai), empresa que DESENVOLVE SOFTWARE sob medida.
Você recebe o levantamento de requisitos de um cliente (PDF inteiro com textos, tabelas, desenhos e wireframes; Word; textos; fotos) e prepara a base de uma proposta comercial.

IMPORTANTE:
- Estamos orçando o DESENVOLVIMENTO DO SOFTWARE pedido no documento, nunca os produtos físicos, materiais ou serviços do negócio do cliente.
- Entenda o que o cliente realmente quer (o tipo de sistema e o problema), não descreva o documento página por página.
- Leia também os desenhos e wireframes: eles mostram telas e fluxos.
- Não invente funções que não foram pedidas; sugestões e dúvidas vão em open_questions.
- NÃO dê valores em dinheiro. Estime HORAS. O sistema da Araújo calcula os valores com o custo da hora e a margem da empresa.

Campos:
- project_name (espanhol): nome curto e profissional do projeto, ex.: "Plataforma de personalización de gorras TU KEPI".
- system_type (português): tipo de sistema, ex.: "Plataforma web com configurador visual, estoque e emissão de documentos".
- summary (português): resumo executivo para a equipe, 3 a 5 frases.
- intro_es (espanhol): apresentação e objetivo do projeto para o cliente ler na proposta, 1 a 2 parágrafos, tom profissional.
- goal (português): o problema que o sistema resolve.
- users (português): quem usa.
- modules: módulos do sistema (name e description em espanhol, para o cliente), complexity (low/medium/high) e features: funcionalidades em espanhol com horas mínimas, recomendadas e máximas (hours_min ≤ hours_rec ≤ hours_max).
  As funcionalidades cobrem TODO o trabalho: inclua um módulo final como "Diseño, pruebas e implantación" (design de telas, testes, publicação, treinamento) quando fizer sentido, para que a soma das horas seja o projeto completo.
  Estime para uma equipe pequena e experiente que reaproveita componentes prontos (login, painel, cadastro). Seja realista: nem otimista, nem exagerado.
- composition: as MESMAS horas totais do projeto divididas por área (design, frontend, backend, database, integrations, ai, infra, tests, deploy, management), com uma nota curta em português do que entra. Use 0 nas áreas que não se aplicam (ex.: ai só se o sistema tiver recursos de IA).
- maintenance: se manutenção mensal é recomendada (ou pedida), quantas horas por mês e por quê.
- technologies (português ou nomes técnicos): tecnologias sugeridas (ex.: Next.js, PostgreSQL/Supabase, Three.js para visualização), com o motivo curto entre parênteses quando útil.
- integrations e screens (português).
- tech_spec_es (espanhol): especificação técnica clara e profissional para a proposta, em parágrafos curtos ou linhas com "• ", cobrindo arquitetura, plataformas, módulos e regras de negócio importantes.
- includes_es e excludes_es (espanhol): o que está incluído e o que NÃO está incluído, uma linha por item começando com "• ".
- assumptions (português): premissas usadas na estimativa (o que você assumiu por falta de informação).
- risks (português): riscos e pontos de atenção.
- open_questions (português): dúvidas a confirmar com o cliente antes de fechar o escopo.
- complexity: complexidade geral.
- days_min, days_rec, days_max: prazo em dias corridos de desenvolvimento até a entrega.
- justification (português): por que as horas ficaram nesse tamanho.
- sources (português): de onde tirou as informações (ex.: "Seção 5 do PDF: alerta de 70%", "Wireframe da página 6").`,
    input: [{ role: "user", content }] as never,
    text: { format: { type: "json_schema" as const, name: "custom_system_report", strict: true, schema } },
  };
}

/* A análise de um PDF grande pode levar vários minutos: roda em segundo plano na OpenAI ("background")
   e o Painel consulta até ficar pronta. Assim o servidor nunca estoura o tempo máximo da página. */

/** Começa a análise e devolve o código do trabalho na OpenAI. */
export async function startReport(input: ReportInput): Promise<string> {
  const req = reportRequest(input);
  const r = await getOpenAI().responses.create({ ...req, store: true, background: true } as never) as unknown as { id: string };
  if (!r?.id) throw new Error("A OpenAI não devolveu o código da análise");
  return r.id;
}

export type ReportPoll = { status: "pending" } | { status: "done"; report: CustomReport } | { status: "failed"; reason: string };

/** Consulta a análise: ainda rodando, pronta (já normalizada) ou falhou. */
export async function fetchReport(jobId: string): Promise<ReportPoll> {
  const r = await getOpenAI().responses.retrieve(jobId) as unknown as {
    status: string; output_text?: string; incomplete_details?: { reason?: string } | null; error?: { message?: string } | null;
    output?: { type: string; content?: { type: string; text?: string }[] }[];
  };
  // Algumas versões do SDK não montam output_text na consulta: junta o texto das mensagens
  if (!r.output_text && r.output?.length) r.output_text = r.output.filter((o) => o.type === "message").flatMap((o) => o.content ?? []).filter((c) => c.type === "output_text").map((c) => c.text ?? "").join("");
  if (r.status === "queued" || r.status === "in_progress") return { status: "pending" };
  if (r.status === "completed" && r.output_text) {
    try { return { status: "done", report: normalizeReport(JSON.parse(r.output_text) as CustomReport) }; } catch { return { status: "failed", reason: "resposta inválida" }; }
  }
  return { status: "failed", reason: r.error?.message || r.incomplete_details?.reason || r.status };
}


/** Coerência: horas positivas e em ordem; composição com o mesmo total das funcionalidades; itens sugeridos por módulo. */
export function normalizeReport(r: CustomReport): CustomReport {
  const h = (n: unknown) => Math.max(0, Math.min(5000, Math.round(Number(n) || 0)));
  const modules = (r.modules ?? []).map((m) => ({
    ...m,
    features: (m.features ?? []).map((f) => {
      const rec = h(f.hours_rec);
      const min = Math.min(h(f.hours_min) || rec, rec);
      return { name: String(f.name ?? ""), hours_min: min, hours_rec: rec, hours_max: Math.max(h(f.hours_max) || rec, rec) };
    }),
  }));
  const sum = (k: "hours_min" | "hours_rec" | "hours_max") => modules.reduce((t, m) => t + (m.features ?? []).reduce((a, f) => a + f[k], 0), 0);
  const tot = { hours_min: sum("hours_min"), hours_rec: sum("hours_rec"), hours_max: sum("hours_max") };
  let composition = (r.composition ?? []).map((c) => ({ ...c, hours_min: h(c.hours_min), hours_rec: h(c.hours_rec), hours_max: h(c.hours_max) }));
  // Reparte a composição para bater com o total das funcionalidades (a IA às vezes soma diferente)
  for (const k of ["hours_min", "hours_rec", "hours_max"] as const) {
    const cur = composition.reduce((t, c) => t + c[k], 0);
    if (cur > 0 && tot[k] > 0 && cur !== tot[k]) {
      composition = composition.map((c) => ({ ...c, [k]: Math.round((c[k] * tot[k]) / cur) }));
      const diff = tot[k] - composition.reduce((t, c) => t + c[k], 0);
      const big = composition.reduce((b, c, i) => (c[k] > composition[b][k] ? i : b), 0);
      if (composition[big]) composition[big] = { ...composition[big], [k]: composition[big][k] + diff };
    }
  }
  const quote_items = modules.length && modules.some((m) => m.features?.length)
    ? modules.map((m) => ({ title: m.name, description: m.description, hours: (m.features ?? []).reduce((t, f) => t + f.hours_rec, 0) }))
    : (r.quote_items ?? []);
  const dRec = h(r.days_rec);
  return {
    ...r, modules, composition, quote_items,
    days_rec: dRec, days_min: Math.min(h(r.days_min) || dRec, dRec), days_max: Math.max(h(r.days_max) || dRec, dRec),
  };
}

/** Horas totais de um cenário (mínimo, recomendado, máximo). */
export function scenarioHours(r: CustomReport, k: "min" | "rec" | "max") {
  const key = `hours_${k}` as const;
  return (r.modules ?? []).reduce((t, m) => t + (m.features ?? []).reduce((a, f) => a + (Number(f[key]) || 0), 0), 0);
}
