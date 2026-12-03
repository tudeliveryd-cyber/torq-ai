import "server-only";
import { getOpenAI, OPENAI_MODEL, safetyId } from "@/lib/ai/openai";
import type { PLang, ProposalText } from "@/lib/proposal";

/* Tradução da proposta para o cliente: devolve os mesmos textos em espanhol e em português.
   Só textos: valores, quantidades e a ordem das listas não mudam. Falhou ou demorou? A proposta segue só no idioma original. */

const str = { type: ["string", "null"] };
const pair = { type: "object", additionalProperties: false, required: ["title", "description"], properties: { title: { type: "string" }, description: { type: "string" } } };
const textSchema = {
  type: "object",
  additionalProperties: false,
  required: ["project_name", "intro", "tech_spec", "technologies", "modules", "items", "extras", "payment_terms", "includes", "excludes", "notes"],
  properties: {
    project_name: str, intro: str, tech_spec: str, technologies: str,
    modules: { type: "array", items: { type: "object", additionalProperties: false, required: ["name", "description", "features"], properties: { name: { type: "string" }, description: { type: "string" }, features: { type: "array", items: { type: "string" } } } } },
    items: { type: "array", items: pair },
    extras: { type: "array", items: pair },
    payment_terms: str, includes: str, excludes: str, notes: str,
  },
};

type Pair = Partial<Record<PLang, ProposalText>>;

function request(text: ProposalText, userId: string) {
  return {
    model: OPENAI_MODEL,
    reasoning: { effort: "low" as const },
    safety_identifier: safetyId(userId),
    max_output_tokens: 32000,
    instructions: `Você traduz propostas comerciais de software da Araújo Tech Sistemas (Paraguai).
Recebe um JSON com os textos de uma proposta (pode estar em espanhol, em português ou misturado).
Devolva o MESMO conteúdo duas vezes: "es" em espanhol do Paraguai (formal, trate o cliente por "usted") e "pt" em português do Brasil (formal).
Regras:
- Traduza fielmente, sem resumir, sem acrescentar nada e sem mudar números, nomes de marcas, nomes de pessoas ou nomes técnicos (Next.js, PostgreSQL etc.).
- Mantenha as quebras de linha e os marcadores ("• ", "- ") exatamente como estão.
- As listas (modules, features, items, extras) devem ter a MESMA quantidade e a MESMA ordem do original.
- Campo nulo continua nulo.`,
    input: JSON.stringify(text),
    text: { format: { type: "json_schema" as const, name: "proposal_translation", strict: true, schema: { type: "object", additionalProperties: false, required: ["es", "pt"], properties: { es: textSchema, pt: textSchema } } } },
  };
}

/** Começa a tradução em segundo plano na OpenAI (o envio da proposta não espera). Devolve o código do trabalho. */
export async function startTranslation(text: ProposalText, userId: string): Promise<string | null> {
  if (!process.env.OPENAI_API_KEY) return null;
  try {
    const res = await getOpenAI().responses.create({ ...request(text, userId), store: true, background: true }, { timeout: 20_000, maxRetries: 1 });
    return res.id ?? null;
  } catch (e) {
    console.error("[proposal-translate:start]", e instanceof Error ? e.message : e);
    return null;
  }
}

/** Confere o trabalho: pronto devolve ES e PT; "failed" se a OpenAI desistiu; null se ainda está rodando. */
export async function fetchTranslation(job: string): Promise<Pair | "failed" | null> {
  try {
    const res = (await getOpenAI().responses.retrieve(job, undefined, { timeout: 10_000, maxRetries: 0 })) as unknown as {
      status: string; output_text?: string; output?: { type: string; content?: { type: string; text?: string }[] }[];
    };
    if (res.status === "queued" || res.status === "in_progress") return null;
    if (res.status !== "completed") return "failed";
    const txt = res.output_text || (res.output ?? []).filter((o) => o.type === "message").flatMap((o) => o.content ?? []).filter((c) => c.type === "output_text").map((c) => c.text ?? "").join("");
    const out = JSON.parse(txt || "null") as { es?: ProposalText; pt?: ProposalText } | null;
    return out?.es && out?.pt ? { es: out.es, pt: out.pt } : "failed";
  } catch (e) {
    console.error("[proposal-translate:fetch]", e instanceof Error ? e.message : e);
    return null;
  }
}
