import type { AccountType } from "@/lib/supabase/types";
import type { ResponseCreateParamsStreaming, ResponseInputItem } from "openai/resources/responses/responses";
import { OPENAI_MODEL, REASONING_EFFORT, safetyId } from "./openai";
import { buildInstructions } from "./system-prompt";
import { describeCodesForModel, extractCodes, type ParsedCode } from "@/lib/obd/codes";
import { describeJ1939ForModel, extractJ1939 } from "@/lib/obd/j1939";
import type { Locale } from "@/lib/i18n/config";
import type { Vehicle } from "@/lib/supabase/types";

export interface HistoryMessage {
  role: "user" | "assistant";
  content: string;
  /** Quantidade de fotos que o usuário enviou nesta mensagem (as imagens antigas não são reenviadas) */
  images?: number;
}

const photoNote = (n: number) => `\n\n[O usuário enviou ${n} foto(s) nesta mensagem; elas já foram analisadas na sua resposta seguinte.]`;

/**
 * Monta a requisição do chat exatamente como o servidor envia à OpenAI.
 * Usado pela rota /api/assistant e pelos scripts de verificação.
 */
export function buildChatRequest({
  history,
  message,
  locale,
  vehicle,
  accountType,
  allowHeavy = false,
  specialties = null,
  planSpecialties = null,
  userId,
  images = [],
}: {
  images?: string[]; // data URLs (JPEG/PNG/WEBP) já validadas no servidor
  history: HistoryMessage[];
  message: string;
  locale: Locale;
  vehicle: Vehicle | null;
  accountType: AccountType;
  /** Plano com veículos pesados (TORQ HEAVY). */
  allowHeavy?: boolean;
  /** Especialidades da conta (migração 16): orientam o assistente, não liberam acesso. */
  specialties?: string[] | null;
  planSpecialties?: readonly string[] | null;
  userId: string;
}): { params: ResponseCreateParamsStreaming; codes: ParsedCode[] } {
  const codes = extractCodes(message, locale);
  const input: ResponseInputItem[] = history.map(
    (m) => ({ role: m.role, content: m.images ? `${m.content}${photoNote(m.images)}` : m.content }) as ResponseInputItem,
  );
  const notes = describeCodesForModel(codes);
  if (notes) {
    input.push({ role: "developer", content: `Códigos OBD2 detectados na próxima mensagem do usuário (referência do TORQ AI):\n${notes}` });
  }
  const heavyNotes = allowHeavy ? describeJ1939ForModel(extractJ1939(message, locale)) : null;
  if (heavyNotes) {
    input.push({ role: "developer", content: `Códigos J1939 (SPN/FMI) detectados na próxima mensagem do usuário (referência do TORQ AI):\n${heavyNotes}` });
  }
  if (images.length) {
    input.push({
      role: "developer",
      content: `A próxima mensagem traz ${images.length} foto(s) enviada(s) pelo usuário. Siga a seção "Análise de fotos" das instruções.`,
    });
    input.push({
      role: "user",
      content: [
        { type: "input_text", text: message },
        ...images.map((url) => ({ type: "input_image" as const, image_url: url, detail: "high" as const })),
      ],
    });
  } else {
    input.push({ role: "user", content: message });
  }

  return {
    codes,
    params: {
      model: OPENAI_MODEL,
      instructions: buildInstructions({ locale, vehicle, accountType, allowHeavy, specialties, planSpecialties }),
      input,
      stream: true,
      store: false,
      reasoning: { effort: REASONING_EFFORT },
      max_output_tokens: 8000,
      safety_identifier: safetyId(userId),
    },
  };
}
