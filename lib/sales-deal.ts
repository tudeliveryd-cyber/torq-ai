import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { STAGES, todayAsuncion, type SalesDeal, type SalesVisit, type Stage } from "@/lib/sales";
import { STAGE, fmtDateTime } from "@/lib/sales-labels";

/*
 * Regras do funil (usadas pelo vendedor no link e pelo escritório no Comercial):
 * - "Venda concretada" só com a contratação confirmada (caixa marcada); interesse, demonstração ou proposta não fecham.
 * - "Perdido" exige o motivo.
 * - "Em análise" e "Retorno programado" exigem uma data de retorno (vira atividade na agenda daquele dia/mês).
 * - Toda mudança fica no histórico do negócio.
 */

export interface Actor { kind: "admin" | "rep"; name: string; repId?: string; lang: "pt" | "es" }
export interface StageInput {
  stage: Stage;
  confirmed?: boolean;
  productId?: string | null;
  plan?: string | null;
  amount?: number | null;
  dueDay?: number | null;
  lostReason?: string | null;
  note?: string | null;
  /** Já existe (ou vai ser criado agora) um retorno com data. */
  hasFollowUp?: boolean;
}

const T = {
  pt: {
    bad: "Etapa inválida.",
    confirm: "Marque “Contratação confirmada” para registrar a venda. Interesse, demonstração ou proposta enviada não contam como venda.",
    lost: "Informe o motivo da perda.",
    follow: "Para “Em análise” ou “Retorno programado”, agende a data do próximo contato.",
    save: "Não foi possível atualizar a etapa.",
  },
  es: {
    bad: "Etapa no válida.",
    confirm: "Marque “Contratación confirmada” para registrar la venta. Interés, demostración o propuesta enviada no cuentan como venta.",
    lost: "Escriba el motivo por el que no contrató.",
    follow: "Para “En análisis” o “Retorno programado”, agende la fecha del próximo contacto.",
    save: "No fue posible actualizar la etapa.",
  },
};

export function parseStageInput(fd: FormData, prefix = ""): StageInput | null {
  const stage = String(fd.get(`${prefix}stage`) ?? "") as Stage;
  if (!STAGES.includes(stage)) return null;
  const txt = (k: string, max: number) => String(fd.get(`${prefix}${k}`) ?? "").trim().slice(0, max) || null;
  const digits = String(fd.get(`${prefix}amount`) ?? "").replace(/\D/g, "");
  const due = Number(fd.get(`${prefix}due_day`));
  const product = String(fd.get(`${prefix}product`) ?? "");
  return {
    stage,
    confirmed: fd.get(`${prefix}confirmed`) === "on",
    productId: /^[0-9a-f-]{36}$/i.test(product) ? product : null,
    plan: txt("plan", 120),
    amount: digits ? Math.min(Number(digits), 99_999_999_999) : null,
    dueDay: due >= 1 && due <= 31 ? due : null,
    lostReason: txt("lost_reason", 500),
    note: txt("stage_note", 1000),
  };
}

/** Confere as regras antes de gravar qualquer coisa. Devolve a mensagem de erro ou null. */
export function checkStage(input: StageInput, lang: "pt" | "es"): string | null {
  if (!STAGES.includes(input.stage)) return T[lang].bad;
  if (input.stage === "won" && !input.confirmed) return T[lang].confirm;
  if (input.stage === "lost" && !input.lostReason) return T[lang].lost;
  if ((input.stage === "analysis" || input.stage === "follow_up") && !input.hasFollowUp) return T[lang].follow;
  return null;
}

/** Aplica a etapa no negócio, registra o histórico e, se for venda, cadastra o cliente para os vencimentos. */
export async function applyStage(db: SupabaseClient, deal: SalesDeal, input: StageInput, actor: Actor, visitId?: string | null): Promise<string | null> {
  const err = checkStage(input, actor.lang);
  if (err) return err;
  const now = new Date().toISOString();
  const changed = input.stage !== deal.stage;
  const patch: Record<string, unknown> = { updated_at: now };
  if (changed) Object.assign(patch, { stage: input.stage, stage_changed_at: now });
  if (input.stage === "won") {
    Object.assign(patch, {
      won_at: deal.won_at ?? now,
      won_rep_id: actor.repId ?? deal.won_rep_id ?? deal.rep_id,
      won_product_id: input.productId ?? deal.won_product_id,
      won_plan: input.plan ?? deal.won_plan,
      won_amount: input.amount ?? deal.won_amount,
    });
  }
  if (input.stage === "lost") Object.assign(patch, { lost_at: now, lost_reason: input.lostReason });
  const { error } = await db.from("sales_deals").update(patch).eq("id", deal.id);
  if (error) return T[actor.lang].save;

  const L = STAGE[actor.lang];
  const parts: (string | null | undefined)[] = [];
  if (input.stage === "won") {
    parts.push(input.plan, input.amount ? `Gs. ${input.amount.toLocaleString("es-PY")}` : null);
  }
  if (input.stage === "lost") parts.push(input.lostReason);
  parts.push(input.note);
  if (changed || parts.some(Boolean)) {
    await db.from("sales_deal_log").insert({
      deal_id: deal.id, visit_id: visitId ?? null, actor: actor.kind, actor_name: actor.name,
      from_stage: changed ? deal.stage : null, to_stage: changed ? input.stage : null,
      detail: [changed ? `${L[deal.stage]} → ${L[input.stage]}` : null, ...parts].filter(Boolean).join(" · ").slice(0, 2000) || null,
    });
  }

  // Venda concretada: entra na tabela de clientes (vencimentos), uma vez só por negócio
  if (input.stage === "won") {
    const { data: existing } = await db.from("sales_clients").select("id").eq("deal_id", deal.id).maybeSingle();
    if (!existing) {
      const today = todayAsuncion();
      await db.from("sales_clients").insert({
        business_name: deal.business_name, contact_name: deal.contact_name, contact_phone: deal.contact_phone, city: deal.city,
        product_id: input.productId ?? deal.won_product_id ?? deal.product_ids[0] ?? null, plan: input.plan, amount: input.amount ?? 0,
        start_date: today, due_day: input.dueDay ?? Number(today.slice(8, 10)),
        rep_id: actor.repId ?? deal.rep_id, deal_id: deal.id, visit_id: visitId ?? null, demo: deal.demo,
      });
    }
  }
  return null;
}

/** Cria o próximo contato como atividade nova (aparece na agenda do dia/mês escolhido). */
export async function createFollowUp(
  db: SupabaseClient,
  deal: SalesDeal,
  from: SalesVisit | null,
  f: { when: string; kind: string; reason: string | null; repId: string },
  actor: Actor,
): Promise<string | null> {
  const { data, error } = await db
    .from("sales_visits")
    .insert({
      rep_id: f.repId, deal_id: deal.id, parent_id: from?.id ?? null, root_id: from ? (from.root_id ?? from.id) : null, kind: f.kind,
      business_name: deal.business_name, contact_name: deal.contact_name, contact_phone: deal.contact_phone,
      address: deal.address, city: deal.city, maps_url: deal.maps_url, product_ids: from?.product_ids ?? deal.product_ids,
      scheduled_at: f.when, instructions: f.reason,
    })
    .select("id")
    .single();
  if (error || !data) return null;
  const txt = actor.lang === "es" ? `Próximo contacto: ${fmtDateTime(f.when, "es")}` : `Próximo contato: ${fmtDateTime(f.when, "pt")}`;
  await db.from("sales_visit_log").insert([
    ...(from ? [{ visit_id: from.id, actor: actor.kind, actor_name: actor.name, action: "follow_up", detail: [txt, f.reason].filter(Boolean).join(" · ") }] : []),
    { visit_id: data.id, actor: actor.kind, actor_name: actor.name, action: "created", detail: from ? (actor.lang === "es" ? `Retorno del ${fmtDateTime(from.scheduled_at, "es")}` : `Retorno de ${fmtDateTime(from.scheduled_at, "pt")}`) : null },
  ]);
  await db.from("sales_deal_log").insert({ deal_id: deal.id, visit_id: data.id, actor: actor.kind, actor_name: actor.name, detail: [txt, f.reason].filter(Boolean).join(" · ") });
  return data.id as string;
}

/** Instalação pedida junto com a venda (dia, hora e o que instalar). */
export function parseInstall(fd: FormData, lang: "pt" | "es"): { when: string; notes: string | null } | { error: string } | null {
  if (fd.get("install") !== "on") return null;
  const d = String(fd.get("install_date") ?? "");
  const t = String(fd.get("install_time") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !/^\d{2}:\d{2}$/.test(t)) return { error: lang === "es" ? "Elija el día y la hora de la instalación." : "Escolha o dia e a hora da instalação." };
  const when = `${d}T${t}:00-03:00`;
  if (new Date(when).getTime() < Date.now() - 12 * 3600e3) return { error: lang === "es" ? "La instalación no puede ser en días anteriores." : "A instalação não pode ser em dias anteriores." };
  const notes = String(fd.get("install_notes") ?? "").trim().slice(0, 1000) || null;
  return { when, notes };
}

/** Marca a instalação como feita no negócio e registra no histórico. */
export async function markInstalled(db: SupabaseClient, dealId: string, visitId: string, actor: Actor, notes: string | null) {
  await db.from("sales_deals").update({ installed_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", dealId);
  await db.from("sales_deal_log").insert({
    deal_id: dealId, visit_id: visitId, actor: actor.kind, actor_name: actor.name,
    detail: [actor.lang === "es" ? "Instalación realizada" : "Instalação realizada", notes].filter(Boolean).join(" · ").slice(0, 2000),
  });
}
