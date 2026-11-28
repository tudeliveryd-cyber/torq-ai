/** Especialidades profissionais (E1). Orientam telas, experiência e IA; o plano continua definindo o acesso. */
export const SPECIALTIES = ["motos", "carros", "caminhoes", "maquinas"] as const;
export type Specialty = (typeof SPECIALTIES)[number];

/** Caminhões e máquinas pesadas fazem parte do plano TORQ HEAVY. */
export const HEAVY_SPECIALTIES: readonly Specialty[] = ["caminhoes", "maquinas"];

export const isSpecialty = (v: unknown): v is Specialty => typeof v === "string" && (SPECIALTIES as readonly string[]).includes(v);

/** Lista válida, sem repetição e na ordem padrão; vazia se nada válido. */
export function parseSpecialties(values: unknown[]): Specialty[] {
  const set = new Set(values.filter(isSpecialty));
  return SPECIALTIES.filter((s) => set.has(s));
}

/** Segmento compatível (leves/pesados) para as especialidades escolhidas no cadastro. */
export const segmentFor = (s: readonly Specialty[]): "light" | "heavy" => (s.some((x) => HEAVY_SPECIALTIES.includes(x)) ? "heavy" : "light");

/** Especialidades padrão de uma conta antiga (conversão generosa, igual à migração 16). */
export const defaultSpecialties = (segment?: string | null): Specialty[] => (segment === "heavy" ? [...SPECIALTIES] : ["motos", "carros"]);
