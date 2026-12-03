import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { RepInvalid } from "@/components/sales/rep-invalid";
import { NewVisitForm } from "@/components/sales/rep-forms";
import { repFromToken, todayAsuncion } from "@/lib/sales";
import { repData } from "@/lib/sales-data";
import { repLang, tr } from "@/lib/rep-lang";

export const dynamic = "force-dynamic";

export default async function RepNewVisit({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const lang = await repLang();
  const t = tr(lang);
  const rep = await repFromToken(token);
  if (!rep) return <RepInvalid lang={lang} />;
  const data = await repData(rep.id);
  if (!data) return <RepInvalid lang={lang} />;
  return (
    <div className="space-y-4">
      <Link href={`/v/${token}`} className="inline-flex min-h-[40px] items-center gap-1.5 text-[14px] font-medium text-graphite-600">
        <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        Agenda
      </Link>
      <section className="rounded-2xl border border-mist-200 bg-white p-5">
        <h1 className="h-display text-[22px]">{t("Nueva visita", "Nova visita")}</h1>
        <p className="mt-1 text-[14px] text-graphite-600">{t("Agende una visita a una empresa nueva. Queda en su agenda y el administrador la ve.", "Agende uma visita a uma empresa nova. Fica na sua agenda e o administrador vê.")}</p>
        <div className="mt-4">
          <NewVisitForm lang={lang} token={token} minDate={todayAsuncion()} products={data.products.filter((p) => p.active).map((p) => ({ id: p.id, name: p.name }))} />
        </div>
      </section>
    </div>
  );
}
