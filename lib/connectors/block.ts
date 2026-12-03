import "server-only";
import { GDIR_PREFIX, setCentralBlocked, setGuiaOnlyBlocked } from "./central";
import { setTorqBlocked } from "./torq";
import { CONNECTOR_LABEL, isConnector } from "./types";

/** Bloqueia ou libera o cliente no sistema dele. Sem sistema ligado, não faz nada (null). */
export async function setBlockedInSystem(c: { source?: string | null; external_id?: string | null; link_ref?: string | null; business_name?: string }, blocked: boolean): Promise<{ ok: true; linkRef: string | null; label: string } | { ok: false; error: string } | null> {
  if (!c.source || !c.external_id || !isConnector(c.source) || c.source === "outro") return null;
  const label = CONNECTOR_LABEL[c.source];
  try {
    if (c.source === "torq") {
      await setTorqBlocked(c.external_id, blocked);
      return { ok: true, linkRef: c.link_ref ?? null, label };
    }
    // Ficha paga da Guía sem cadastro de cobrança na Central: só tira ou devolve a ficha
    if (c.source === "guia" && c.external_id.startsWith(GDIR_PREFIX)) {
      const g = await setGuiaOnlyBlocked(c.link_ref ?? c.external_id.slice(GDIR_PREFIX.length), c.business_name ?? "", blocked);
      return { ok: true, linkRef: g.linkRef, label };
    }
    const r = await setCentralBlocked(c.external_id, blocked, c.link_ref ?? null);
    return { ok: true, linkRef: r.linkRef, label };
  } catch (e) {
    return { ok: false, error: `${label}: ${(e instanceof Error ? e.message : String(e)).slice(0, 250)}` };
  }
}
