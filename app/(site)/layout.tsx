import { SiteHeader } from "@/components/site/header";
import { SiteFooter } from "@/components/site/footer";
import { RevealOnScroll } from "@/components/site/reveal";
import { WhatsAppButton } from "@/components/site/whatsapp-button";
import { getDictionary } from "@/lib/i18n/server";
import { getUser } from "@/lib/supabase/server";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const { t, locale } = await getDictionary();
  const user = await getUser();
  return (
    <>
      <SiteHeader t={t.nav} locale={locale} dashboardLabel={user ? t.app.nav.dashboard : undefined} />
      <main>{children}</main>
      <SiteFooter t={t} />
      <RevealOnScroll />
      <WhatsAppButton label={t.nav.whatsapp} message={t.nav.whatsappMessage} />
    </>
  );
}
