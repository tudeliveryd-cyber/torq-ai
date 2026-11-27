import type { Metadata } from "next";
import { LegalPage } from "@/components/site/legal-page";
import { getDictionary } from "@/lib/i18n/server";
import { fmt } from "@/lib/i18n/format";
import { LEGAL_UPDATED, privacyPolicy } from "@/lib/legal/content";

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await getDictionary();
  return { title: privacyPolicy(locale).title, alternates: { canonical: "/privacidade" } };
}

export default async function Page() {
  const { t, locale } = await getDictionary();
  const date = new Intl.DateTimeFormat(locale === "pt" ? "pt-BR" : "es-PY", { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${LEGAL_UPDATED}T12:00:00Z`));
  return <LegalPage doc={privacyPolicy(locale)} updated={fmt(t.legal.updated, { date })} />;
}
