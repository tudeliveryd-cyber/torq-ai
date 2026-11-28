import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Limpa o texto digitado na busca (caracteres que têm significado nos filtros da API). */
export const cleanQuery = (q: string | undefined | null) => (q ?? "").replace(/[,()%*\\:"']/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);

/** Minúsculas e sem acentos, igual à coluna search_text do banco (função search_norm). */
export const normalizeSearch = (q: string) => q.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export const PAGE_SIZE = 50;

export function pageFrom(value: string | undefined) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 && n < 100000 ? n : 1;
}

/** IDs dos clientes cuja placa de algum veículo contém o texto. */
async function clientIdsByPlate(supabase: SupabaseClient, workshopId: string, q: string) {
  const { data } = await supabase.from("shop_vehicles").select("client_id").eq("workshop_id", workshopId).ilike("plate", `%${q}%`).limit(100);
  return [...new Set(((data ?? []) as { client_id: string }[]).map((v) => v.client_id))];
}

/**
 * Filtro de busca de clientes por nome, telefone, documento ou placa.
 * Usa a coluna sem acentos (migração 12); se ela ainda não existir, volta à busca anterior.
 */
export async function clientSearchFilters(supabase: SupabaseClient, workshopId: string, q: string) {
  const ids = await clientIdsByPlate(supabase, workshopId, q);
  const byId = ids.length ? `id.in.(${ids.join(",")})` : "";
  return {
    normalized: [`search_text.ilike.%${normalizeSearch(q)}%`, byId].filter(Boolean).join(","),
    legacy: [`name.ilike.%${q}%`, `phone.ilike.%${q}%`, byId].filter(Boolean).join(","),
  };
}

export interface PickerClient {
  id: string;
  name: string;
  vehicles: { id: string; label: string }[];
}

const vehicleLabel = (v: { make: string; model: string; year: number | null; plate: string | null }) =>
  [v.make, v.model, v.year ?? ""].join(" ").trim() + (v.plate ? ` · ${v.plate}` : "");

/** Clientes para os seletores (Nova OS, Agenda): os primeiros por nome ou os que combinam com a busca. */
export async function pickerClients(
  supabase: SupabaseClient,
  workshopId: string,
  opts: { q?: string; include?: string | null; limit?: number } = {},
): Promise<{ clients: PickerClient[]; total: number }> {
  const limit = opts.limit ?? 30;
  const q = cleanQuery(opts.q);
  const select = "id, name, shop_vehicles(id, make, model, year, plate)";
  type Row = { id: string; name: string; shop_vehicles: { id: string; make: string; model: string; year: number | null; plate: string | null }[] | null };
  const base = () => supabase.from("clients").select(select, { count: "exact" }).eq("workshop_id", workshopId).order("name").limit(limit);

  let rows: Row[] = [];
  let total = 0;
  if (q) {
    const f = await clientSearchFilters(supabase, workshopId, q);
    let res = await base().or(f.normalized);
    if (res.error) res = await base().or(f.legacy);
    rows = (res.data ?? []) as unknown as Row[];
    total = res.count ?? rows.length;
  } else {
    const res = await base();
    rows = (res.data ?? []) as unknown as Row[];
    total = res.count ?? rows.length;
  }
  if (opts.include && !rows.some((r) => r.id === opts.include)) {
    const { data } = await supabase.from("clients").select(select).eq("workshop_id", workshopId).eq("id", opts.include).maybeSingle();
    if (data) rows = [data as unknown as Row, ...rows];
  }
  return {
    total,
    clients: rows.map((r) => ({ id: r.id, name: r.name, vehicles: (r.shop_vehicles ?? []).map((v) => ({ id: v.id, label: vehicleLabel(v) })) })),
  };
}
