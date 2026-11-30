const NAMES: Record<string, string> = { motos: "Motos", carros: "Carros", caminhoes: "Caminhões", maquinas: "Máquinas" };

/** Nome do plano com as especialidades que ele cobre (ex.: "TORQ MULTI · Carros + Caminhões"), para o admin. */
export function planLabel(name: string, specialties?: string[] | null) {
  const list = (specialties ?? []).map((s) => NAMES[s]).filter(Boolean);
  if (!list.length) return name;
  return `${name} · ${list.length === 4 ? "Todas" : list.join(" + ")}`;
}
