import Link from "@/components/app/app-link";
import { Plus, Search } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { getDictionary } from "@/lib/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getMyWorkshop, shopVehicleLabel } from "@/lib/workshop";
import { cleanQuery, clientSearchFilters, PAGE_SIZE, pageFrom } from "@/lib/workshop-search";
import { Pager } from "@/components/workshop/pager";

export default async function ClientsPage({ searchParams }: { searchParams: Promise<{ q?: string; p?: string }> }) {
  const [{ t }, mine, sp] = await Promise.all([getDictionary(), getMyWorkshop(), searchParams]);
  if (!mine?.workshop) return null; // o layout mostra o cadastro da oficina
  const ws = mine.workshop;
  const w = t.app.workshop;
  const q = cleanQuery(sp.q);
  const page = pageFrom(sp.p);
  const supabase = await createClient();

  // Lista paginada, com o total, para que nenhum cliente fique fora da tela sem aviso
  const base = () =>
    supabase
      .from("clients")
      .select("id, name, phone, shop_vehicles(make, model, year, plate)", { count: "exact" })
      .eq("workshop_id", ws.id)
      .order("name")
      .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  let res;
  if (q) {
    const f = await clientSearchFilters(supabase, ws.id, q);
    res = await base().or(f.normalized);
    if (res.error) res = await base().or(f.legacy); // coluna de busca sem acentos ainda não criada
  } else {
    res = await base();
  }
  const clients = res.data ?? [];
  const total = res.count ?? clients.length;
  const hrefFor = (n: number) => `/oficina/clientes?${new URLSearchParams({ ...(q ? { q } : {}), ...(n > 1 ? { p: String(n) } : {}) }).toString()}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="h-display text-2xl">{w.clients.title}</h1>
        <div className="flex gap-2">
          <form className="relative flex-1 sm:flex-none" role="search">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-graphite-500" strokeWidth={1.75} aria-hidden="true" />
            <Input name="q" defaultValue={sp.q ?? ""} placeholder={w.clients.search} aria-label={w.clients.search} className="h-10 w-full pl-9 sm:w-72" />
          </form>
          {mine!.canWrite && (
            <ButtonLink href="/oficina/clientes/novo" size="sm" className="h-10 shrink-0">
              <Plus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              <span className="hidden sm:inline">{w.clients.new}</span>
            </ButtonLink>
          )}
        </div>
      </div>

      {clients.length === 0 ? (
        <p className="rounded-xl border border-dashed border-mist-300 bg-white px-6 py-12 text-center text-sm text-graphite-600">{q ? w.list.noResults : w.clients.empty}</p>
      ) : (
        <ul className="divide-y divide-mist-200 overflow-hidden rounded-xl border border-mist-200 bg-white">
          {clients.map((c) => {
            const vs = (c.shop_vehicles ?? []) as { make: string; model: string; year: number | null; plate: string | null }[];
            return (
              <li key={c.id}>
                <Link href={`/oficina/clientes/${c.id}`} className="flex flex-col gap-0.5 px-5 py-3.5 hover:bg-mist sm:flex-row sm:items-center sm:gap-6">
                  <span className="font-medium sm:w-64 sm:truncate">{c.name}</span>
                  <span className="text-sm text-graphite-600 sm:w-40">{c.phone ?? "—"}</span>
                  <span className="min-w-0 flex-1 truncate text-sm text-graphite-500">{vs.map(shopVehicleLabel).join(" · ") || "—"}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <Pager page={page} pageSize={PAGE_SIZE} total={total} hrefFor={hrefFor} labels={w.list} />
    </div>
  );
}
