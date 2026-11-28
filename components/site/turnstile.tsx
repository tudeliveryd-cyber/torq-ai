"use client";

import Script from "next/script";

/** Caixa de verificação "não sou robô" da Cloudflare. Invisível quando não há chave configurada. */
export function Turnstile() {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  if (!siteKey) return null;
  return (
    <>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" strategy="afterInteractive" />
      <div className="cf-turnstile min-h-[65px]" data-sitekey={siteKey} data-theme="light" data-size="flexible" />
    </>
  );
}
