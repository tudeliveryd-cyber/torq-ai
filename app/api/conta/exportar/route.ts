import { NextResponse } from "next/server";
import { createClient, getUser } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { getMyWorkshop } from "@/lib/workshop";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Linhas pedidas por vez. A API do Supabase devolve no máximo 1000 por consulta ("Max rows"). */
const PAGE = 1000;
/** Limite de segurança por seção (evita laço infinito se a API se comportar de forma inesperada). */
const MAX_ROWS = 500_000;

type PageFn = (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: unknown }>;

/**
 * Cópia dos dados do usuário em JSON (portabilidade: LGPD art. 18 / Ley 7593/2025).
 *
 * Para o dono da oficina inclui também os dados da oficina (clientes, veículos, ordens de serviço,
 * itens, agenda e equipe). Os dados são lidos página por página, para não ficarem cortados em
 * 1000 linhas, e enviados aos poucos (streaming), para não esbarrar no limite de 4,5 MB por
 * resposta das funções da Vercel. O campo "complete" no fim do arquivo diz se tudo foi lido.
 */
export async function GET() {
  if (!isSupabaseConfigured) return NextResponse.json({ error: "not_configured" }, { status: 503 });
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const supabase = await createClient();
  const uid = user.id;
  const [{ data: profile }, mine] = await Promise.all([supabase.from("profiles").select("*").eq("id", uid).maybeSingle(), getMyWorkshop()]);
  // Somente o dono leva os dados da oficina; a equipe exporta apenas os próprios dados
  const workshop = mine?.role === "owner" ? mine.workshop : null;

  const sections: [string, PageFn][] = [
    ["vehicles", (a, b) => supabase.from("vehicles").select("*").eq("user_id", uid).order("created_at").order("id").range(a, b)],
    ["conversations", (a, b) => supabase.from("conversations").select("*").eq("user_id", uid).order("created_at").order("id").range(a, b)],
    ["messages", (a, b) => supabase.from("messages").select("conversation_id, role, content, created_at").eq("user_id", uid).order("created_at").order("id").range(a, b)],
    ["attachments", (a, b) => supabase.from("attachments").select("id, conversation_id, kind, mime_type, size_bytes, created_at, expires_at").eq("user_id", uid).order("created_at").order("id").range(a, b)],
    ["reports", (a, b) => supabase.from("reports").select("*").eq("user_id", uid).order("created_at").order("id").range(a, b)],
    ["subscriptions", (a, b) => supabase.from("subscriptions").select("*").eq("user_id", uid).order("created_at").order("id").range(a, b)],
    ["payments", (a, b) => supabase.from("payments").select("*").eq("user_id", uid).order("created_at").order("id").range(a, b)],
  ];
  if (workshop) {
    const ws = workshop.id;
    sections.push(
      ["workshop_members", (a, b) => supabase.from("workshop_members").select("user_id, role, created_at").eq("workshop_id", ws).order("created_at").order("user_id").range(a, b)],
      ["clients", (a, b) => supabase.from("clients").select("*").eq("workshop_id", ws).order("created_at").order("id").range(a, b)],
      ["shop_vehicles", (a, b) => supabase.from("shop_vehicles").select("*").eq("workshop_id", ws).order("created_at").order("id").range(a, b)],
      ["service_orders", (a, b) => supabase.from("service_orders").select("*").eq("workshop_id", ws).order("number").order("id").range(a, b)],
      ["service_order_items", (a, b) => supabase.from("service_order_items").select("*").eq("workshop_id", ws).order("created_at").order("id").range(a, b)],
      ["appointments", (a, b) => supabase.from("appointments").select("*").eq("workshop_id", ws).order("starts_at").order("id").range(a, b)],
    );
  }

  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const write = (s: string) => controller.enqueue(enc.encode(s));
      let complete = true;
      try {
        write(`{\n"exported_at": ${JSON.stringify(new Date().toISOString())},\n`);
        write(`"account": ${JSON.stringify({ id: uid, email: user.email, created_at: user.created_at })},\n`);
        write(`"profile": ${JSON.stringify(profile ?? null)}`);
        if (workshop) write(`,\n"workshop": ${JSON.stringify(workshop)}`);
        for (const [key, page] of sections) {
          write(`,\n${JSON.stringify(key)}: [`);
          let n = 0;
          try {
            // Avança pelo número de linhas recebidas até vir uma página vazia: funciona com
            // qualquer limite por consulta que o projeto do Supabase tenha configurado.
            while (n < MAX_ROWS) {
              const { data, error } = await page(n, n + PAGE - 1);
              if (error) {
                complete = false;
                break;
              }
              if (!data?.length) break;
              for (const row of data) write(`${n++ ? "," : ""}\n${JSON.stringify(row)}`);
            }
          } catch {
            complete = false;
          }
          write("\n]"); // fecha a lista mesmo após falha, para o arquivo continuar sendo JSON válido
        }
      } catch {
        complete = false;
      }
      write(`,\n"complete": ${complete},\n"note": ${JSON.stringify("Fotos e gravações não são incluídas como arquivos; podem ser vistas e baixadas em Conta > Fotos e gravações.")}\n}\n`);
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="torq-ai-meus-dados-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
