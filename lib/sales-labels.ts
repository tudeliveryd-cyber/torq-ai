/* Textos da agenda comercial: admin em português, vendedor em espanhol. */
export const KIND = {
  pt: { visit: "Visita", call: "Ligação", whatsapp: "WhatsApp", install: "Instalação" },
  es: { visit: "Visita", call: "Llamada", whatsapp: "WhatsApp", install: "Instalación" },
} as const;
export const STATUS = {
  pt: { scheduled: "Agendada", done: "Realizada", not_done: "Não realizada", canceled: "Cancelada" },
  es: { scheduled: "Agendada", done: "Realizada", not_done: "No se pudo", canceled: "Cancelada" },
} as const;
export const INTEREST = {
  pt: { high: "Muito interesse", medium: "Algum interesse", low: "Pouco interesse", none: "Sem interesse" },
  es: { high: "Mucho interés", medium: "Algo de interés", low: "Poco interés", none: "Sin interés" },
} as const;
export const ACTION = {
  pt: { created: "Criada", rescheduled: "Reprogramada", reported: "Resultado registrado", edited: "Editada", canceled: "Cancelada", follow_up: "Novo contato agendado", closed: "Venda concretada", deleted: "Excluída da agenda", restored: "Restaurada", undone: "Alteração desfeita", extra: "Visita extra registrada" },
  es: { created: "Creada", rescheduled: "Reprogramada", reported: "Resultado registrado", edited: "Editada", canceled: "Cancelada", follow_up: "Nuevo contacto agendado", closed: "Venta concretada", deleted: "Eliminada de la agenda", restored: "Restaurada", undone: "Cambio deshecho", extra: "Visita extra registrada" },
} as const;
/** Nomes dos campos da visita, para mostrar o que mudou em cada alteração. */
export const VISIT_FIELD: Record<string, string> = {
  rep_id: "vendedor", kind: "tipo", business_name: "estabelecimento", contact_name: "contato", contact_phone: "telefone", address: "endereço",
  city: "cidade", maps_url: "link do mapa", scheduled_at: "data e hora", product_ids: "sistemas", instructions: "orientações", status: "situação",
  interest: "interesse", result_notes: "resultado", reported_at: "data do registro", did_demo: "demonstração", sent_proposal: "proposta",
  amount: "valor", deleted_at: "exclusão", deleted_by: "exclusão", delete_reason: "motivo da exclusão",
};
/** "data e hora, orientações" (sem repetir). Exclusão aparece como "excluída/restaurada". */
export function changedText(changed: string[], snapshot?: { deleted_at?: string | null }) {
  const names = new Set<string>();
  for (const k of changed) {
    if (k === "deleted_at") names.add(!snapshot ? "exclusão" : snapshot.deleted_at ? "restaurada" : "excluída");
    else if (k !== "deleted_by" && k !== "delete_reason" && k !== "reported_at") names.add(VISIT_FIELD[k] ?? k);
  }
  return [...names].join(", ") || "dados da visita";
}

export const STAGE = {
  pt: { new: "Novo contato", visited: "Visita realizada", negotiating: "Em negociação", analysis: "Em análise", follow_up: "Retorno programado", won: "Venda concretada", lost: "Perdido" },
  es: { new: "Nuevo contacto", visited: "Visita realizada", negotiating: "En negociación", analysis: "En análisis", follow_up: "Retorno programado", won: "Venta concretada", lost: "Perdido" },
} as const;
export const STAGE_HINT = {
  pt: { new: "Ainda não foi visitado", visited: "Conheceu o sistema", negotiating: "Discutindo plano e valor", analysis: "Pensando ou consultando os sócios", follow_up: "Tem data para voltar", won: "Contratação confirmada", lost: "Decidiu não contratar" },
  es: { new: "Todavía no fue visitado", visited: "Conoció el sistema", negotiating: "Conversando plan y valor", analysis: "Pensando o consultando a sus socios", follow_up: "Tiene fecha para volver", won: "Contratación confirmada", lost: "Decidió no contratar" },
} as const;
export const stageTone = (s: string) => (s === "won" ? "ok" : s === "lost" ? "bad" : s === "negotiating" || s === "analysis" ? "warn" : s === "follow_up" ? "brand" : "neutral") as "ok" | "bad" | "warn" | "brand" | "neutral";
export const fmtGs = (n: number) => `Gs. ${Math.round(n).toLocaleString("es-PY")}`;
export const statusTone = (s: string) => (s === "done" ? "ok" : s === "scheduled" ? "brand" : s === "not_done" ? "warn" : "neutral") as "ok" | "brand" | "warn" | "neutral";
export const interestTone = (i: string | null) => (i === "high" ? "ok" : i === "medium" ? "brand" : i === "low" ? "warn" : "neutral") as "ok" | "brand" | "warn" | "neutral";

const fmt = (locale: string, opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { timeZone: "America/Asuncion", ...opts });
export const fmtDayLong = (iso: string, l: "pt" | "es") => {
  const s = fmt(l === "pt" ? "pt-BR" : "es-PY", { weekday: "long", day: "numeric", month: "long" }).format(new Date(iso));
  return s.charAt(0).toUpperCase() + s.slice(1);
};
export const fmtDateShort = (iso: string, l: "pt" | "es") => fmt(l === "pt" ? "pt-BR" : "es-PY", { day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(iso));
export const fmtTime = (iso: string) => fmt("es-PY", { hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
export const fmtDateTime = (iso: string, l: "pt" | "es") => `${fmtDateShort(iso, l)} ${fmtTime(iso)}`;

/* Pedidos de sistema personalizado (migração 35) */
/** Status comerciais das propostas (migração 38). */
export const CUSTOM_STATUS: Record<string, string> = {
  draft: "Em elaboração", review: "Aguardando revisão", sent: "Enviada ao cliente", viewed: "Visualizada", negotiating: "Em negociação",
  changes: "Alteração solicitada", approved: "Aprovada", rejected: "Recusada", expired: "Expirada", converted: "Convertida em projeto",
};
export const CUSTOM_STATUS_ES: Record<string, string> = {
  draft: "En preparación", review: "En revisión", sent: "Presupuesto enviado", viewed: "Visto por el cliente", negotiating: "En negociación",
  changes: "Cambios pedidos", approved: "Aprobado", rejected: "Rechazado", expired: "Vencido", converted: "Proyecto en marcha",
};
export const customTone = (s: string) =>
  (["approved", "converted"].includes(s) ? "ok" : ["rejected", "expired"].includes(s) ? "bad" : ["sent", "viewed", "negotiating"].includes(s) ? "brand" : ["review", "changes"].includes(s) ? "warn" : "neutral") as "ok" | "bad" | "brand" | "warn" | "neutral";
