/**
 * Leitura centralizada das variáveis de ambiente.
 * Aceita tanto os nomes novos do Supabase (publishable key) quanto os antigos (anon key).
 */
export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const supabasePublicKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublicKey);

export const googleAuthEnabled = process.env.NEXT_PUBLIC_AUTH_GOOGLE_ENABLED === "true";

/**
 * Endereço de uma prévia da Vercel (homologação), quando não há endereço configurado.
 * NEXT_PUBLIC_VERCEL_BRANCH_URL é preenchida pela própria Vercel (variáveis de sistema).
 */
const previewUrl = () => {
  const host = process.env.NEXT_PUBLIC_VERCEL_BRANCH_URL ?? process.env.VERCEL_BRANCH_URL;
  return process.env.NEXT_PUBLIC_VERCEL_ENV === "preview" || process.env.VERCEL_ENV === "preview" ? (host ? `https://${host}` : undefined) : undefined;
};

export function siteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? previewUrl() ?? "http://localhost:3000").replace(/\/$/, "");
}

/** Endereço do sistema (subdomínio próprio, ex.: https://app.torqai.com). Sem ele, usa o do site. */
export function appUrl() {
  return (process.env.NEXT_PUBLIC_APP_URL ?? process.env.NEXT_PUBLIC_SITE_URL ?? previewUrl() ?? "http://localhost:3000").replace(/\/$/, "");
}
