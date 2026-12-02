import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { RepInvalid } from "@/components/sales/rep-invalid";
import { ExtraVisitForm } from "@/components/sales/extra-visit-form";
import { asuncionParts, repFromToken } from "@/lib/sales";
import { repData } from "@/lib/sales-data";

export const dynamic = "force-dynamic";

export default async function RepExtraVisit({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const rep = await repFromToken(token);
  if (!rep) return <RepInvalid />;
  const data = await repData(rep.id);
  if (!data) return <RepInvalid />;
  const now = asuncionParts(new Date().toISOString());
  const deals = data.deals.filter((d) => d.stage !== "lost").map((d) => ({ id: d.id, name: d.city ? `${d.business_name} · ${d.city}` : d.business_name }));
  return (
    <div className="space-y-4">
      <Link href={`/v/${token}`} className="inline-flex min-h-[40px] items-center gap-1.5 text-[14px] font-medium text-graphite-600">
        <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        Agenda
      </Link>
      <section className="rounded-2xl border border-mist-200 bg-white p-5">
        <h1 className="h-display text-[22px]">Visita extra</h1>
        <p className="mt-1 text-[14px] text-graphite-600">Registre una atención que hizo sin estar agendada (el cliente llamó, apareció o usted pasó). Queda como realizada y el administrador la ve.</p>
        <div className="mt-4">
          <ExtraVisitForm token={token} deals={deals} products={data.products.filter((p) => p.active).map((p) => ({ id: p.id, name: p.name }))} today={now.date} now={now.time} />
        </div>
      </section>
    </div>
  );
}
