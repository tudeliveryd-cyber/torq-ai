import type { Metadata } from "next";
import { PublicQuoteView, quoteMetadata, tokenFrom } from "@/components/quote/public-quote";

export const dynamic = "force-dynamic";

/** Link curto do orçamento: /p/<nome-da-oficina>/<código>. O nome é só para leitura; vale o código. */
export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  return quoteMetadata(tokenFrom((await params).code));
}

export default async function Page({ params, searchParams }: { params: Promise<{ slug: string; code: string }>; searchParams: Promise<{ r?: string }> }) {
  const [{ slug, code }, { r }] = await Promise.all([params, searchParams]);
  return <PublicQuoteView token={tokenFrom(code)} r={r} back={`/p/${encodeURIComponent(slug)}/${code}`} />;
}
