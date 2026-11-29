import type { Diagnosis } from "@/lib/ai/diagnosis-types";

// Tipos do banco (espelham supabase/migrations). Atualize junto com as migrações.

export type AccountType = "mechanic" | "workshop";
export type FuelType = "gasoline" | "ethanol" | "flex" | "diesel" | "cng" | "hybrid" | "electric";
export type MessageRole = "user" | "assistant";

export const fuelTypes: FuelType[] = ["flex", "gasoline", "ethanol", "diesel", "cng", "hybrid", "electric"];
export type VehicleCategory = "car" | "pickup" | "motorcycle" | "truck" | "trailer" | "bus" | "agricultural" | "machinery";
export const vehicleCategories: VehicleCategory[] = ["car", "pickup", "motorcycle", "truck", "trailer", "bus", "agricultural", "machinery"];
export type Segment = "light" | "heavy";
/** Tratores e máquinas pesadas medem uso em horas de motor (horímetro). */
export const usesHours = (c?: string | null) => c === "agricultural" || c === "machinery";
/** Veículos pesados (diesel pesado, J1939). */
export const isHeavy = (c?: string | null) => c === "truck" || c === "trailer" || c === "bus" || c === "agricultural" || c === "machinery";

export interface Plan {
  id: string;
  name: string;
  price_monthly_usd: number;
  price_yearly_usd: number;
  allow_workshop: boolean;
  /** Caminhões, ônibus e máquinas agrícolas (plano TORQ HEAVY). */
  allow_heavy?: boolean;
  max_team_members: number;
  /** Tipos de conta que podem contratar o plano. */
  account_types: AccountType[];
  /** Segmento em que o plano é vendido: leves ou pesados (TORQ HEAVY). */
  segment?: Segment;
  description: string;
  monthly_queries: number | null;
  max_vehicles: number | null;
  allow_media: boolean;
  allow_reports: boolean;
  active: boolean;
  sort_order: number;
  /** Migração 17: especialidades liberadas pelo plano (planos antigos: null). */
  specialties?: ("motos" | "carros" | "caminhoes" | "maquinas")[] | null;
  /** Migração 17: preço semestral (5,5 mensalidades nos planos com preço automático). */
  price_semiannual_usd?: number | null;
  auto_pricing?: boolean;
  /** Migração 17: aparece na página de preços (planos antigos ficam só para quem já assina). */
  public_listed?: boolean;
  /** Migração 17: "diagnosis" = conta por diagnóstico (acompanhamento grátis); "reply" = cada resposta. */
  quota_unit?: "reply" | "diagnosis";
}

export interface Profile {
  id: string;
  suspended: boolean;
  suspended_reason: string | null;
  full_name: string;
  account_type: AccountType;
  segment?: Segment;
  /** Especialidades (migração 16). Ausente enquanto a migração não for aplicada. */
  specialties?: ("motos" | "carros" | "caminhoes" | "maquinas")[] | null;
  specialties_confirmed_at?: string | null;
  locale: "pt" | "es";
  plan_id: string;
  created_at: string;
  updated_at: string;
}

export interface Vehicle {
  id: string;
  user_id: string;
  make: string;
  model: string;
  year: number;
  engine: string | null;
  fuel: FuelType;
  category: VehicleCategory;
  mileage: number;
  plate: string | null;
  created_at: string;
  updated_at: string;
}

export interface Conversation {
  id: string;
  user_id: string;
  vehicle_id: string | null;
  title: string;
  diagnosis: Diagnosis | null;
  diagnosis_model: string | null;
  diagnosis_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  user_id: string;
  role: MessageRole;
  content: string;
  model: string | null;
  obd_codes: string[];
  created_at: string;
}

export function vehicleLabel(v: Pick<Vehicle, "make" | "model" | "year" | "engine">) {
  return [v.make, v.model, v.engine, v.year].filter(Boolean).join(" ");
}
