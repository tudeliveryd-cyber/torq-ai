import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { billingStatus, chargeStage, todayAsuncion, type SalesClient } from "@/lib/sales";

const WHO = "Bloqueio automático";
const monthPt = (period: string) => new Intl.DateTimeFormat("pt-BR", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${period}T12:00:00Z`)).replace(".", "");

/**
 * Etapa 4: rotina diária do Painel Araújo Tech. Se o bloqueio automático estiver ligado (migração 30),
 * bloqueia quem passou da tolerância e leva o bloqueio para o sistema do cliente. Desligado, não faz nada.
 */
export async function runAutoBlock(db: SupabaseClient, opts: { force?: boolean } = {}) {
  const { data: cfg, error: cErr } = await db.from("sales_config").select("auto_block").eq("id", 1).maybeSingle();
  if (cErr) return { skipped: "Falta rodar a migração 30.", blocked: 0, errors: [] as string[] };
  if (!cfg?.auto_block && !opts.force) return { skipped: "Bloqueio automático desligado.", blocked: 0, errors: [] as string[] };

  const today = todayAsuncion();
  const [{ data: cs }, { data: pays }] = await Promise.all([
    db.from("sales_clients").select("*").eq("status", "active").is("blocked_at", null).eq("demo", false).limit(5000),
    db.from("sales_client_payments").select("client_id, period").limit(50000),
  ]);
  const paid = new Map<string, Set<string>>();
  for (const p of (pays ?? []) as { client_id: string; period: string }[]) (paid.get(p.client_id) ?? paid.set(p.client_id, new Set()).get(p.client_id)!).add(p.period);

  const { setBlockedInSystem } = await import("@/lib/connectors/block");
  let blocked = 0;
  const errors: string[] = [];
  for (const c of (cs ?? []) as SalesClient[]) {
    if (c.needs_review) continue; // valor ainda não confirmado: não bloqueia sozinho
    const st = billingStatus(c, paid.get(c.id) ?? new Set(), today);
    if (chargeStage(c, st.days).stage !== "to_block") continue;
    const reason = `Atrasado ${-st.days} dia(s) · vencimento de ${monthPt(st.period)} (automático)`;
    const now = new Date().toISOString();
    const { error } = await db.from("sales_clients").update({ blocked_at: now, blocked_by: WHO, block_reason: reason.slice(0, 300), updated_at: now }).eq("id", c.id).is("blocked_at", null);
    if (error) { errors.push(`${c.business_name}: ${error.message}`); continue; }
    blocked++;
    await db.from("sales_client_log").insert({ client_id: c.id, actor_name: WHO, action: "blocked", detail: reason.slice(0, 500) });
    const r = await setBlockedInSystem(c, true);
    if (!r) continue;
    if (r.ok) {
      await db.from("sales_clients").update({ sync_state: "ok", sync_error: null, sync_at: now, ...(r.linkRef ? { link_ref: r.linkRef } : {}) }).eq("id", c.id);
      await db.from("sales_client_log").insert({ client_id: c.id, actor_name: WHO, action: "system_blocked", detail: `Bloqueado no ${r.label}` });
    } else {
      errors.push(`${c.business_name}: ${r.error}`);
      await db.from("sales_clients").update({ sync_state: "error", sync_error: r.error.slice(0, 300), sync_at: now }).eq("id", c.id);
      await db.from("sales_client_log").insert({ client_id: c.id, actor_name: WHO, action: "system_error", detail: r.error.slice(0, 500) });
    }
  }
  await db.from("sales_config").update({ auto_last_run: new Date().toISOString(), auto_last_count: blocked, auto_last_error: errors.length ? errors.join(" | ").slice(0, 500) : null }).eq("id", 1);
  return { skipped: null, blocked, errors };
}
