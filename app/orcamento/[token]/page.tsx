import type { Metadata } from "next";
import { PublicQuoteView, quoteMetadata, tokenFrom } from "@/components/quote/public-quote";

export const dynamic = "force-dynamic";

/** Link longo do orçamento (enviado antes do link curto). */
export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  return quoteMetadata(tokenFrom((await params).token));
}

export default async function Page({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ r?: string }> }) {
  const [{ token }, { r }] = await Promise.all([params, searchParams]);
  return <PublicQuoteView token={tokenFrom(token)} r={r} back={`/orcamento/${token}`} />;
}
