import { renderQuoteOg, quoteOgSize } from "@/lib/quote-og";
import { tokenFrom } from "@/components/quote/public-quote";

export const runtime = "nodejs";
export const alt = "Presupuesto";
export const size = quoteOgSize;
export const contentType = "image/png";

export default async function Og({ params }: { params: Promise<{ token: string }> }) {
  return renderQuoteOg(tokenFrom((await params).token));
}
