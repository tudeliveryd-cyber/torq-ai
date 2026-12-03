import "server-only";
import { CONNECTOR_LABEL, type Connector, type FoundClient } from "./types";
import { dueDateOf, todayAsuncion } from "@/lib/sales";

/*
 * Busca os clientes de todos os sistemas e coloca no Comercial os que ainda não estão lá.
 * Nunca apaga nem muda valor/vencimento de quem já está no Comercial: só liga um cliente
 * cadastrado à mão ao sistema dele (mesmo sistema + mesmo nome) e cria os novos com "falta confirmar o valor".
 */

type Db = { from: (t: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any
type Source = { key: "torq" | "central"; list: () => Promise<FoundClient[]> };

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const NAME_HINT: Record<Connector, RegExp> = {
  torq: /torq/, vitrix: /vitrix|catalog/, guia: /guia/, agenda: /agenda|salo|barbe/, caixa: /caixa|caja|entrega/, pulpito: /pulpito/, igreja: /igreja|iglesia/, outro: /^$/,
};

/** Próximo vencimento a partir de hoje para um dia do mês. */
export function nextDueFromDay(day: number, today: string) {
  let period = `${today.slice(0, 7)}-01`;
  let due = dueDateOf(period, day);
  if (due < today) {
    const [y, m] = period.split("-").map(Number);
    const d = new Date(Date.UTC(y, m, 1));
    period = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-01`;
    due = dueDateOf(period, day);
  }
  return due;
}

/** Linha nova de cliente para o Comercial a partir do que o sistema conhece. Exportado para teste. */
export function newClientRow(f: FoundClient, productId: string | null, today: string) {
  const reg = f.registeredAt ? f.registeredAt.slice(0, 10) : today;
  const dueDay = Number((f.nextDue ?? reg).slice(8, 10)) || Number(today.slice(8, 10));
  // A cobrança no Comercial começa no vencimento em aberto do sistema (nunca cobra meses antigos).
  const firstDue = f.nextDue ?? nextDueFromDay(dueDay, today);
  return {
    business_name: f.name, product_id: productId, plan: f.plan, amount: f.amount ?? 0,
    start_date: reg <= firstDue ? reg : firstDue, due_day: dueDay, first_due: firstDue, status: "active",
    contact_name: f.contactName, contact_phone: f.phone, city: f.city,
    source: f.connector, external_id: f.externalId, registered_at: f.registeredAt, needs_review: !f.trial, ...(f.linkRef ? { link_ref: f.linkRef } : {}),
    // em teste no sistema: entra como teste (fora da cobrança) até alguém terminar o teste
    ...(f.trial ? { trial_until: f.nextDue ?? today } : {}),
    ...(f.suspended ? { blocked_at: new Date().toISOString(), blocked_by: CONNECTOR_LABEL[f.connector], block_reason: "Já estava suspenso no sistema" } : {}),
  };
}

export interface SyncResult { found: number; added: number; linked: number; errors: string[]; skipped?: boolean }

export async function syncClients(db: Db, sources: Source[], opts: { force?: boolean; minMinutes?: number } = {}): Promise<SyncResult> {
  const res: SyncResult = { found: 0, added: 0, linked: 0, errors: [] };
  const { data: state, error: stErr } = await db.from("sales_sync").select("*");
  if (stErr) return { ...res, errors: ["Falta rodar a migração 27 no Supabase."] };
  const last = new Map((state ?? []).map((s: { connector: string; last_run: string | null }) => [s.connector, s.last_run]));
  const due = sources.filter((s) => {
    const l = last.get(s.key);
    return opts.force || !l || Date.now() - new Date(l as string).getTime() > (opts.minMinutes ?? 10) * 60e3;
  });
  if (!due.length) return { ...res, skipped: true };

  const saveState = async (row: Record<string, unknown> & { connector: string }) => {
    if (!last.has(row.connector)) {
      await db.from("sales_sync").insert({ connector: row.connector });
      last.set(row.connector, null);
    }
    await db.from("sales_sync").update(row).eq("connector", row.connector);
  };
  const found: FoundClient[] = [];
  for (const s of due) {
    const now = new Date().toISOString();
    try {
      const list = await s.list();
      found.push(...list);
      await saveState({ connector: s.key, last_run: now, last_ok: now, last_error: null, found: list.length });
    } catch (e) {
      const msg = (e instanceof Error ? e.message : String(e)).slice(0, 300);
      res.errors.push(`${s.key === "torq" ? "TORQ" : "Central Araújo Tech"}: ${msg}`);
      await saveState({ connector: s.key, last_run: now, last_error: msg });
    }
  }
  res.found = found.length;

  // Sistemas do Comercial ligados a cada conector (liga pelo nome ou cria, oculto para os vendedores)
  const { data: prods } = await db.from("sales_products").select("id, name, connector");
  const products = (prods ?? []) as { id: string; name: string; connector: string | null }[];
  const productOf = new Map<string, string>();
  for (const p of products) if (p.connector) productOf.set(p.connector, p.id);
  // Sistemas principais sempre têm a sua aba em Clientes, mesmo antes do primeiro cliente
  const MAIN: Connector[] = ["guia", "vitrix", "torq", "agenda", "pulpito", "caixa", "igreja"];
  for (const c of [...new Set([...MAIN, ...found.map((f) => f.connector)])]) {
    if (productOf.has(c)) continue;
    const byName = products.find((p) => !p.connector && NAME_HINT[c].test(norm(p.name)));
    if (byName) {
      const { error } = await db.from("sales_products").update({ connector: c }).eq("id", byName.id);
      if (!error) { productOf.set(c, byName.id); byName.connector = c; continue; }
    }
    const { data: np } = await db.from("sales_products").insert({ name: CONNECTOR_LABEL[c], connector: c, active: false, sort: 90 }).select("id").single();
    if (np) productOf.set(c, np.id);
  }

  if (!found.length) return res;
  const { data: cur } = await db.from("sales_clients").select("id, business_name, product_id, source, external_id, link_ref").limit(5000);
  const existing = (cur ?? []) as { id: string; business_name: string; product_id: string | null; source: string | null; external_id: string | null; link_ref?: string | null }[];
  const known = new Set(existing.filter((c) => c.source && c.external_id).map((c) => `${c.source}|${c.external_id}`));
  const today = todayAsuncion();
  for (const f of found) {
    if (known.has(`${f.connector}|${f.externalId}`)) {
      // Púlpito/Igrejas ligado à conta do app na Central: guarda a licença da conta no cliente
      if ((f.connector === "pulpito" || f.connector === "igreja") && f.linkRef) {
        const c = existing.find((x) => x.source === f.connector && x.external_id === f.externalId);
        if (c && c.link_ref !== f.linkRef) await db.from("sales_clients").update({ link_ref: f.linkRef }).eq("id", c.id);
      }
      continue;
    }
    const pid = productOf.get(f.connector) ?? null;
    // Ficha da Guía que já veio do Registro rápido e agora tem cadastro de cobrança na Central: passa a usar o cadastro
    if (f.connector === "guia" && !f.externalId.startsWith("gdir-")) {
      const quick = existing.find((c) => c.source === "guia" && String(c.external_id ?? "").startsWith("gdir-") && norm(c.business_name) === norm(f.name));
      if (quick) {
        const { error } = await db.from("sales_clients").update({ external_id: f.externalId }).eq("id", quick.id);
        if (!error) { quick.external_id = f.externalId; res.linked++; known.add(`${f.connector}|${f.externalId}`); }
        continue;
      }
    }
    // Já cadastrado à mão no Comercial (mesmo sistema e mesmo nome): só liga ao sistema
    const manual = existing.find((c) => !c.source && norm(c.business_name) === norm(f.name) && (!c.product_id || c.product_id === pid));
    if (manual) {
      const { error } = await db.from("sales_clients").update({ source: f.connector, external_id: f.externalId, registered_at: f.registeredAt, product_id: manual.product_id ?? pid }).eq("id", manual.id);
      if (!error) { manual.source = f.connector; res.linked++; known.add(`${f.connector}|${f.externalId}`); }
      continue;
    }
    const { error } = await db.from("sales_clients").insert(newClientRow(f, pid, today));
    if (!error) { res.added++; known.add(`${f.connector}|${f.externalId}`); }
    else if (error.code !== "23505") res.errors.push(`Não foi possível trazer ${f.name}`);
  }
  return res;
}
