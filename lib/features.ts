/**
 * Recursos em teste. A análise de ruído fica ligada só na homologação (deploy de prévia da Vercel)
 * ou quando NEXT_PUBLIC_NOISE_ANALYSIS=1; na produção continua desligada até ser aprovada.
 */
export function noiseAnalysisEnabled() {
  // Desligado: no teste (29/11/2026) a IA de áudio não diferenciou imitação com a boca de ruído real.
  // Só liga com NEXT_PUBLIC_NOISE_ANALYSIS=1 (não definido em nenhum ambiente).
  return process.env.NEXT_PUBLIC_NOISE_ANALYSIS === "1";
}

export const NOISE_MAX_SECONDS = 20;
export const NOISE_MIN_SECONDS = 3;
export const NOISE_SAMPLE_RATE = 22050;
export const NOISE_MAX_BYTES = 2 * 1024 * 1024;
