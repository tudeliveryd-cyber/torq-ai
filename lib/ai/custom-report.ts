import "server-only";
import { getOpenAI, OPENAI_MODEL, safetyId } from "@/lib/ai/openai";

/* Relatório de sistema personalizado (Painel Araújo Tech): a IA lê o PDF de especificações e a descrição do pedido
   e organiza o que o cliente quer, para a equipe orçar. Sugere os itens do orçamento (sem valores). */

export interface CustomReport {
  summary: string;
  goal: string;
  users: string[];
  modules: { name: string; description: string }[];
  screens: string[];
  integrations: string[];
  open_questions: string[];
  complexity: "low" | "medium" | "high";
  quote_items: { title: string; description: string; hours?: number }[];
}

const str = { type: "string" } as const;
const list = { type: "array", items: str } as const;
const schema = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "goal", "users", "modules", "screens", "integrations", "open_questions", "complexity", "quote_items"],
  properties: {
    summary: str,
    goal: str,
    users: list,
    modules: { type: "array", items: { type: "object", additionalProperties: false, required: ["name", "description"], properties: { name: str, description: str } } },
    screens: list,
    integrations: list,
    open_questions: list,
    complexity: { type: "string", enum: ["low", "medium", "high"] },
    quote_items: { type: "array", items: { type: "object", additionalProperties: false, required: ["title", "description", "hours"], properties: { title: str, description: str, hours: { type: "integer" } } } },
  },
};

export async function customReport({ business, description, pdf, userId }: { business: string; description: string; pdf?: { name: string; base64: string } | null; userId: string }): Promise<CustomReport> {
  const content: Record<string, unknown>[] = [];
  if (pdf) content.push({ type: "input_file", filename: pdf.name || "especificacoes.pdf", file_data: `data:application/pdf;base64,${pdf.base64}` });
  content.push({ type: "input_text", text: `Cliente: ${business}\n\nDescrição do pedido (escrita pela equipe):\n${description}${pdf ? "\n\nO PDF anexo traz as especificações do sistema." : ""}` });
  const response = await getOpenAI().responses.create({
    model: OPENAI_MODEL,
    reasoning: { effort: "low" },
    store: false,
    safety_identifier: safetyId(userId),
    max_output_tokens: 6000,
    instructions: `Você ajuda uma empresa de software (Araújo Tech Sistemas, Paraguai) a entender o sistema sob medida que um cliente quer, para depois orçar.
Leia a descrição e, se houver, o PDF de especificações. Organize:
- summary: 2 a 4 frases sobre o que é o sistema.
- goal: o problema do cliente que o sistema resolve.
- users: quem vai usar (ex.: dono, caixa, cliente final).
- modules: as partes do sistema, cada uma com o que faz.
- screens: as principais telas.
- integrations: integrações citadas ou necessárias (WhatsApp, pagamentos, impressora, notas fiscais...). Vazio se não houver.
- open_questions: o que falta saber para orçar com segurança.
- complexity: low, medium ou high.
- quote_items: itens para o orçamento do cliente (um por módulo ou entrega, como "Cadastro de clientes", "Instalação e treinamento"), com descrição curta e clara para o cliente ler, e hours: as horas de trabalho estimadas para entregar esse item (análise, desenvolvimento, testes e ajustes), pensando em uma equipe pequena que já tem sistemas prontos parecidos. Seja realista, nem otimista nem exagerado. Não coloque valores em dinheiro.
Use só o que está no material; não invente funções que o cliente não pediu (pode sugerir em open_questions).
Escreva summary, goal, users, modules, screens, integrations e open_questions em português do Brasil.
Escreva quote_items em espanhol do Paraguai, porque o cliente lê o orçamento em espanhol.`,
    input: [{ role: "user", content }] as never,
    text: { format: { type: "json_schema", name: "custom_system_report", strict: true, schema } },
  });
  if (response.status !== "completed" || !response.output_text) throw new Error(`Relatório não concluído (${response.status})`);
  return JSON.parse(response.output_text) as CustomReport;
}
