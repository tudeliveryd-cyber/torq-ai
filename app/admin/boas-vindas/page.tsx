import { AdminPage } from "@/components/admin/ui";
import { CopyText } from "@/components/admin/copy-text";
import { requireAdmin } from "@/lib/admin";
import { MANUALS } from "@/lib/help";
import { welcomeKit } from "@/lib/welcome";

export const metadata = { title: "Boas-vindas" };

export default async function WelcomePage() {
  await requireAdmin();
  const app = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_SITE_URL || "";
  const kits = [
    { lang: "Espanhol", kit: welcomeKit("es", app) },
    { lang: "Português", kit: welcomeKit("pt", app) },
  ];
  return (
    <AdminPage title="Boas-vindas ao cliente" subtitle="Kit para enviar quando uma contratação nova for confirmada. Nada é enviado automaticamente: copie a mensagem e envie pelo WhatsApp ou e-mail do cliente.">
      <section className="rounded-xl border border-mist-200 bg-white p-6" data-testid="welcome-files">
        <h2 className="font-semibold">Manual oficial</h2>
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          <a href={MANUALS.pt.mobile} target="_blank" rel="noopener" className="inline-flex h-10 items-center rounded-lg border border-mist-200 px-3.5 hover:border-graphite-500">Português · celular</a>
          <a href={MANUALS.pt.print} target="_blank" rel="noopener" className="inline-flex h-10 items-center rounded-lg border border-mist-200 px-3.5 hover:border-graphite-500">Português · imprimir</a>
          <a href={MANUALS.es.mobile} target="_blank" rel="noopener" className="inline-flex h-10 items-center rounded-lg border border-mist-200 px-3.5 hover:border-graphite-500">Espanhol · celular</a>
          <a href={MANUALS.es.print} target="_blank" rel="noopener" className="inline-flex h-10 items-center rounded-lg border border-mist-200 px-3.5 hover:border-graphite-500">Espanhol · imprimir</a>
          <a href={MANUALS.pt.booklet} target="_blank" rel="noopener" className="inline-flex h-10 items-center rounded-lg border border-mist-200 px-3.5 hover:border-graphite-500">Gráfica A5 · português</a>
          <a href={MANUALS.es.booklet} target="_blank" rel="noopener" className="inline-flex h-10 items-center rounded-lg border border-mist-200 px-3.5 hover:border-graphite-500">Gráfica A5 · espanhol</a>
          <a href="/ajuda" target="_blank" rel="noopener" className="inline-flex h-10 items-center rounded-lg border border-mist-200 px-3.5 hover:border-graphite-500">Central de ajuda</a>
        </div>
      </section>
      {kits.map(({ lang, kit }) => (
        <section key={lang} className="rounded-xl border border-mist-200 bg-white p-6" data-testid="welcome-kit">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-semibold">Mensagem de boas-vindas · {lang}</h2>
            <CopyText text={kit.whatsapp} label="Copiar mensagem" />
          </div>
          <p className="mt-1 text-xs text-graphite-500">Assunto para e-mail: {kit.emailSubject}</p>
          <pre className="mt-4 whitespace-pre-wrap [overflow-wrap:anywhere] rounded-lg bg-mist p-4 font-sans text-sm leading-relaxed">{kit.whatsapp}</pre>
        </section>
      ))}
    </AdminPage>
  );
}
