import type { Metadata } from "next";
import { Mail, MessageCircle, Clock } from "lucide-react";
import { ContactForm } from "@/components/site/contact-form";
import { getDictionary } from "@/lib/i18n/server";
import { getProfile, getUser } from "@/lib/supabase/server";
import { supportEmail, supportHours, supportWhatsapp } from "@/lib/support";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDictionary();
  return { title: t.contact.title, description: t.contact.subtitle, alternates: { canonical: t.auth.paths.contact } };
}

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ assunto?: string }> }) {
  const [{ t, locale }, user, profile, sp] = await Promise.all([getDictionary(), getUser(), getProfile(), searchParams]);
  const c = t.contact;
  const email = supportEmail();
  const whatsapp = supportWhatsapp();
  return (
    <section className="bg-mist">
      <div className="container grid gap-8 py-14 sm:py-20 lg:grid-cols-[1fr_320px]">
        <div className="rounded-xl border border-mist-200 bg-white p-6 sm:p-10">
          <h1 className="h-display text-3xl">{c.title}</h1>
          <p className="mb-8 mt-3 leading-relaxed text-graphite-600">{c.subtitle}</p>
          <ContactForm t={c} defaults={{ name: profile?.full_name ?? "", email: user?.email ?? "", topic: sp.assunto }} />
        </div>
        {(email || whatsapp) && (
          <aside className="h-fit rounded-xl border border-mist-200 bg-white p-6">
            <h2 className="font-semibold">{c.direct}</h2>
            <ul className="mt-4 space-y-3 text-sm">
              {email && (
                <li>
                  <a href={`mailto:${email}`} className="flex items-center gap-3 text-graphite hover:text-brand">
                    <Mail className="h-4 w-4 text-graphite-500" strokeWidth={1.75} aria-hidden="true" />
                    {email}
                  </a>
                </li>
              )}
              {whatsapp && (
                <li>
                  <a href={`https://wa.me/${whatsapp}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 text-graphite hover:text-brand">
                    <MessageCircle className="h-4 w-4 text-graphite-500" strokeWidth={1.75} aria-hidden="true" />
                    {c.whatsappLabel} +{whatsapp}
                  </a>
                </li>
              )}
              <li className="flex items-center gap-3 text-graphite-600" data-testid="support-hours">
                <Clock className="h-4 w-4 text-graphite-500" strokeWidth={1.75} aria-hidden="true" />
                {supportHours(locale)}
              </li>
            </ul>
          </aside>
        )}
      </div>
    </section>
  );
}
