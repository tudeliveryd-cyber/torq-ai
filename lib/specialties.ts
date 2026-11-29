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

/** Especialidade de cada tipo de veículo (para ordenar listas; nunca para esconder veículos). */
export const SPECIALTY_OF_CATEGORY: Record<string, Specialty> = {
  motorcycle: "motos",
  car: "carros",
  pickup: "carros",
  truck: "caminhoes",
  trailer: "caminhoes",
  bus: "caminhoes",
  agricultural: "maquinas",
  machinery: "maquinas",
};

/** Ordena os tipos de veículo: primeiro os das especialidades escolhidas, depois os demais (todos continuam disponíveis). */
export function sortCategoriesBySpecialty<T extends string>(categories: readonly T[], specialties?: readonly string[] | null): T[] {
  if (!specialties?.length) return [...categories];
  const on = (c: T) => specialties.includes(SPECIALTY_OF_CATEGORY[c]);
  return [...categories.filter(on), ...categories.filter((c) => !on(c))];
}

/**
 * O plano libera este tipo de veículo? Planos novos (migração 17) trazem a lista de especialidades;
 * nos antigos vale a regra de antes: pesados só com o plano TORQ HEAVY.
 */
export function planAllowsCategory(plan: { specialties?: readonly string[] | null; allow_heavy?: boolean | null }, category?: string | null) {
  const spec = SPECIALTY_OF_CATEGORY[category ?? "car"] ?? "carros";
  if (plan.specialties?.length) return plan.specialties.includes(spec);
  return !HEAVY_SPECIALTIES.includes(spec) || Boolean(plan.allow_heavy);
}

/** Especialidades que o plano libera (planos antigos: leves; HEAVY: as quatro). */
export function planSpecialties(plan: { specialties?: readonly string[] | null; allow_heavy?: boolean | null }): Specialty[] {
  if (plan.specialties?.length) return parseSpecialties([...plan.specialties]);
  return plan.allow_heavy ? [...SPECIALTIES] : ["motos", "carros"];
}
