/* Textos da agenda comercial: admin em português, vendedor em espanhol. */
export const KIND = {
  pt: { visit: "Visita", call: "Ligação", whatsapp: "WhatsApp" },
  es: { visit: "Visita", call: "Llamada", whatsapp: "WhatsApp" },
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
  pt: { created: "Criada", rescheduled: "Reprogramada", reported: "Resultado registrado", edited: "Editada", canceled: "Cancelada", follow_up: "Novo contato agendado" },
  es: { created: "Creada", rescheduled: "Reprogramada", reported: "Resultado registrado", edited: "Editada", canceled: "Cancelada", follow_up: "Nuevo contacto agendado" },
} as const;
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
