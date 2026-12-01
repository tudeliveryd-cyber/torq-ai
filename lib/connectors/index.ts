import "server-only";
import { listCentralClients, serviceAccount, serviceAccountState } from "./central";
import { listTorqClients } from "./torq";
import { syncClients } from "./sync";

type Db = Parameters<typeof syncClients>[0];

/** Conectores ativos: TORQ sempre; Central só quando a chave do Firebase está na Vercel. */
export function activeSources() {
  return [
    { key: "torq" as const, list: listTorqClients },
    ...(serviceAccount() ? [{ key: "central" as const, list: listCentralClients }] : []),
  ];
}
export const centralConfigured = () => !!serviceAccount();
export const centralState = serviceAccountState;
export const syncAll = (db: Db, opts?: { force?: boolean }) => syncClients(db, activeSources(), opts);
