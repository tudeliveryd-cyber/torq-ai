import type { Metadata } from "next";
import { ErrorScreen } from "@/components/error-screen";
import { ButtonLink } from "@/components/ui/button";
import { getDictionary } from "@/lib/i18n/server";

export const metadata: Metadata = { title: "404", robots: { index: false } };

export default async function NotFound() {
  const { t } = await getDictionary();
  return (
    <ErrorScreen code="404" title={t.errors.notFoundTitle} text={t.errors.notFoundText}>
      <ButtonLink href="/painel">{t.errors.panel}</ButtonLink>
      <ButtonLink href="/" variant="secondary">{t.errors.home}</ButtonLink>
    </ErrorScreen>
  );
}
