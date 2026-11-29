import "server-only";
import { cache } from "react";
import { createClient, getUser } from "@/lib/supabase/server";
import { formatMoney } from "@/lib/config/plans";
import type { Locale } from "@/lib/i18n/config";

export interface Workshop {
  id: string;
  owner_id: string;
  name: string;
  legal_id: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  country: string;
  currency: "PYG" | "BRL" | "USD";
}

/** Oficina do usuário (como dono ou equipe), papel e se pode alterar dados. */
export const getMyWorkshop = cache(async () => {
  const user = await getUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data: member } = await supabase.from("workshop_members").select("*").eq("user_id", user.id).maybeSingle();
  if (!member) return { workshop: null, role: null, canWrite: false, specialties: null };
  const [{ data: ws }, { data: canWrite }] = await Promise.all([
    supabase.from("workshops").select("*").eq("id", member.workshop_id).maybeSingle(),
    supabase.rpc("can_write_workshop", { p_workshop: member.workshop_id }),
  ]);
  const workshop = (ws as Workshop | null) ?? null;
  // Especialidades (migração 16): as do membro, ou as da oficina quando o membro não tem próprias
  const own = (member as { specialties?: string[] | null }).specialties;
  const specialties = own?.length ? own : ((workshop as { specialties?: string[] | null } | null)?.specialties ?? null);
  return { workshop, role: member.role as "owner" | "staff", canWrite: canWrite === true, specialties };
});

export const shopMoney = (value: number, currency: string, locale: Locale) => formatMoney(Number(value) || 0, currency, locale);

/** Converte erros do banco em chaves de tradução da área da oficina. */
export function workshopError(message?: string) {
  if (!message) return "generic";
  if (message.includes("specialty_plan_required")) return "heavy_plan_required";
  for (const k of ["heavy_plan_required", "workshop_account_required", "plan_required", "team_limit", "user_not_found", "already_member", "not_owner", "invalid_link", "order_closed", "already_invited", "invalid_invite", "owner_only", "order_delivered", "photo_limit"]) if (message.includes(k)) return k;
  if (message.includes("row-level security")) return "plan_required";
  if (message.includes("violates foreign key") || message.includes("23503")) return "in_use";
  return "generic";
}

const TZ: Record<string, string> = {
  PY: "America/Asuncion",
  BR: "America/Sao_Paulo",
  AR: "America/Argentina/Buenos_Aires",
  UY: "America/Montevideo",
  BO: "America/La_Paz",
  OTHER: "America/Asuncion",
};
/** Fuso horário da oficina (pelo país cadastrado). */
export const workshopTz = (country?: string | null) => TZ[country ?? "PY"] ?? TZ.PY;

const tag = (locale: Locale) => (locale === "pt" ? "pt-BR" : "es-PY");

/** Diferença (minutos) entre o fuso e UTC num instante. */
function offsetMinutes(at: Date, timeZone: string) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
      .formatToParts(at)
      .map((x) => [x.type, x.value]),
  );
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return Math.round((asUtc - at.getTime()) / 60000);
}

/** "2026-12-01" + "08:30" no fuso informado -> Date (UTC). */
export function zonedToUtc(date: string, time: string, timeZone: string) {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  let ts = guess - offsetMinutes(new Date(guess), timeZone) * 60000;
  ts = guess - offsetMinutes(new Date(ts), timeZone) * 60000;
  return new Date(ts);
}

/** Dia local (YYYY-MM-DD) de um instante no fuso informado. */
export function localDay(at: Date | string, timeZone: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(at));
}

export const shopDate = (v: string | Date, locale: Locale, timeZone: string) =>
  new Intl.DateTimeFormat(tag(locale), { timeZone, day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(v));
export const shopTime = (v: string | Date, locale: Locale, timeZone: string) =>
  new Intl.DateTimeFormat(tag(locale), { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(v));
export const shopWeekday = (day: string, locale: Locale) =>
  new Intl.DateTimeFormat(tag(locale), { timeZone: "UTC", weekday: "short", day: "2-digit", month: "2-digit" }).format(new Date(`${day}T12:00:00Z`));
export const numTag = tag;

/** Soma dias a uma data YYYY-MM-DD. */
export function addDays(day: string, n: number) {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** Segunda-feira da semana de um dia YYYY-MM-DD. */
export function weekStart(day: string) {
  const dow = new Date(`${day}T12:00:00Z`).getUTCDay();
  return addDays(day, -((dow + 6) % 7));
}

export interface ShopVehicle {
  id: string;
  client_id: string;
  make: string;
  model: string;
  year: number | null;
  engine: string | null;
  fuel: string | null;
  category: string;
  mileage: number | null;
  plate: string | null;
  vin: string | null;
  notes: string | null;
}
/** Unidade de uso do veículo: horas para tratores e máquinas (horímetro), km para os demais. */
export const usageUnit = (category?: string | null) => (category === "agricultural" || category === "machinery" ? "h" : "km");

export const shopVehicleLabel = (v: Pick<ShopVehicle, "make" | "model" | "year" | "plate">) =>
  [v.make, v.model, v.year ?? ""].join(" ").trim() + (v.plate ? ` · ${v.plate}` : "");

/** Início do mês (UTC) e do mês seguinte para "YYYY-MM" no fuso da oficina. */
export function monthRange(month: string, timeZone: string) {
  const [y, m] = month.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  return { from: zonedToUtc(`${month}-01`, "00:00", timeZone).toISOString(), to: zonedToUtc(`${next}-01`, "00:00", timeZone).toISOString() };
}
