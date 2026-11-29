/**
 * Recursos em teste. A análise de ruído fica ligada só na homologação (deploy de prévia da Vercel)
 * ou quando NEXT_PUBLIC_NOISE_ANALYSIS=1; na produção continua desligada até ser aprovada.
 */
export function noiseAnalysisEnabled() {
  return process.env.NEXT_PUBLIC_NOISE_ANALYSIS === "1" || process.env.NEXT_PUBLIC_VERCEL_ENV === "preview";
}

export const NOISE_MAX_SECONDS = 20;
export const NOISE_MIN_SECONDS = 3;
export const NOISE_SAMPLE_RATE = 22050;
export const NOISE_MAX_BYTES = 2 * 1024 * 1024;
