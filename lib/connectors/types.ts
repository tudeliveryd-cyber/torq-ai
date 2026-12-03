/* Conectores do Comercial: cada sistema da Araújo Tech sabe listar os clientes dele.
   (Etapa 2: listar. Etapa 3: bloquear e liberar. Etapa 5: criar o acesso.) */

export const CONNECTORS = ["torq", "vitrix", "guia", "agenda", "caixa", "pulpito", "igreja", "outro"] as const;
export type Connector = (typeof CONNECTORS)[number];
export const CONNECTOR_LABEL: Record<Connector, string> = {
  torq: "TORQ AI", vitrix: "Vitrix", guia: "Guía de Santa Rita", agenda: "Agenda para Salões e Barbearias",
  caixa: "Caixa de Entregas", pulpito: "Meu Púlpito", igreja: "Sistema para igrejas", outro: "Outro sistema",
};
export const isConnector = (v: unknown): v is Connector => (CONNECTORS as readonly string[]).includes(String(v));

/** Um cliente como o sistema de origem o conhece. Só dados de cadastro e cobrança (nunca senha). */
export interface FoundClient {
  connector: Connector;
  externalId: string;
  name: string;
  plan: string | null;
  amount: number | null; // Gs. por mês, quando o sistema sabe
  registeredAt: string | null; // ISO
  nextDue: string | null; // AAAA-MM-DD, próximo vencimento no sistema de origem
  contactName: string | null;
  phone: string | null;
  city: string | null;
  suspended: boolean;
  trial?: boolean; // em teste no sistema (Central: campo trial)
  linkRef?: string; // Guía: id da ficha
}
