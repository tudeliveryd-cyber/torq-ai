import type { Metadata } from "next";
import { createHash } from "node:crypto";
import Image from "next/image";
import { CheckCircle2, XCircle } from "lucide-react";
import araujoLogo from "@/public/brand/araujo-tech-logo-branco.png";
import { fmtGs } from "@/lib/sales-labels";
import { ClientDecisionForm } from "@/components/sales/client-decision-form";
import { BackToAraujo } from "@/components/sales/back-to-araujo";
import { PrintProposal } from "@/components/sales/print-proposal";

/* Página pública do orçamento de sistema personalizado: o cliente vê e aprova (ou recusa). Em espanhol. */

export const metadata: Metadata = { title: "Presupuesto · Araújo Tech Sistemas", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const fmtDate = (iso: string) => new Intl.DateTimeFormat("es-PY", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Asuncion" }).format(new Date(iso));

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-mist">
      <header className="bg-[#0B0414] print:bg-[#0B0414] [print-color-adjust:exact]">
        <div className="mx-auto flex h-16 max-w-2xl items-center justify-between px-4">
          <a href="https://araujotechsistemas.com" aria-label="Araújo Tech Sistemas" data-testid="proposal-logo"><Image src={araujoLogo} alt="Araújo Tech Sistemas" priority sizes="160px" className="h-9 w-auto" /></a>
          <div className="print:hidden"><BackToAraujo /></div>
        </div>
      </header>
      <main className="mx-auto max-w-2xl space-y-4 px-4 py-6">{children}</main>
    </div>
  );
}

export default async function Proposal({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { adminClient } = await import("@/lib/supabase/admin");
  const admin = adminClient();
  const valid = admin && token.length >= 20 && token.length <= 100;
  const { data: r } = valid
    ? await admin.from("sales_custom_requests").select("*").eq("share_hash", createHash("sha256").update(token).digest("hex")).maybeSingle()
    : { data: null };
  if (!r || r.deleted_at || !r.share_expires_at || (new Date(r.share_expires_at).getTime() < Date.now() && !r.client_decision)) {
    return (
      <Shell>
        <section className="rounded-2xl border border-mist-200 bg-white p-6 text-center" data-testid="proposal-invalid">
          <h1 className="h-display text-xl">Enlace no válido</h1>
          <p className="mt-2 text-graphite-600">Este enlace venció o fue reemplazado. Pida uno nuevo a Araújo Tech Sistemas.</p>
        </section>
      </Shell>
    );
  }
  const { data: photoRows } = await admin!.from("sales_custom_request_photos").select("storage_path").eq("request_id", r.id).order("created_at");
  const paths = ((photoRows ?? []) as { storage_path: string }[]).map((p) => p.storage_path);
  const { data: signed } = paths.length ? await admin!.storage.from("sales-custom").createSignedUrls(paths, 3600) : { data: [] };
  const urls = (signed ?? []).map((s) => s.signedUrl).filter(Boolean) as string[];

  return (
    <Shell>
      <section className="rounded-2xl border border-mist-200 bg-white p-5 sm:p-6" data-testid="proposal">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-brand">Presupuesto de sistema a medida</p>
            <h1 className="h-display mt-2 text-[24px] leading-tight">{r.business_name}</h1>
            {r.contact_name && <p className="mt-1 text-graphite-600">Atención: {r.contact_name}</p>}
          </div>
          <div className="shrink-0 text-right text-[12px] text-graphite-500">
            <p className="font-semibold text-graphite">N.º {String(r.id).slice(0, 6).toUpperCase()}</p>
            {r.updated_at && <p>{fmtDate(r.updated_at)}</p>}
          </div>
        </div>
        <div className="mt-5 rounded-xl bg-mist/70 p-4">
          <p className="text-[13px] font-semibold text-graphite-600">Lo que vamos a desarrollar</p>
          <p className="mt-1.5 whitespace-pre-line text-[15px]">{r.description}</p>
        </div>
        {urls.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {urls.map((u) => (
              <a key={u} href={u} target="_blank" rel="noopener noreferrer" className="block h-24 w-24 overflow-hidden rounded-lg border border-mist-200">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={u} alt="Referencia" className="h-full w-full object-cover" />
              </a>
            ))}
          </div>
        )}
        {Array.isArray(r.quote_items) && r.quote_items.length > 0 && (
          <div className="mt-5 overflow-hidden rounded-2xl border border-mist-200" data-testid="proposal-items">
            <div className="flex items-center justify-between bg-mist/70 px-4 py-2.5 text-[12px] font-semibold uppercase tracking-[0.06em] text-graphite-600">
              <span>Detalle del presupuesto</span><span>Valor</span>
            </div>
            <ul className="divide-y divide-mist-200">
              {(r.quote_items as { title: string; description: string; amount: number }[]).map((i, k) => (
                <li key={k} className="flex items-start gap-3 px-4 py-3.5 [break-inside:avoid]">
                  <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0B0414] text-[11px] font-semibold text-[#FFC21A] [print-color-adjust:exact]">{k + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-semibold">{i.title}</p>
                    {i.description && <p className="mt-0.5 whitespace-pre-line text-[14px] leading-snug text-graphite-600">{i.description}</p>}
                  </div>
                  <p className="shrink-0 text-[15px] font-semibold tabular-nums">{i.amount ? fmtGs(Number(i.amount)) : "Incluido"}</p>
                </li>
              ))}
            </ul>
            <div className="flex items-end justify-between gap-3 bg-[#0B0414] px-4 py-4 text-white [print-color-adjust:exact]">
              <div>
                <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#FFC21A]">Total</p>
                <p className="text-[12px] text-white/60">{r.quote_items.length} {r.quote_items.length === 1 ? "ítem" : "ítems"}</p>
              </div>
              <p className="h-display text-[26px] leading-none tabular-nums">{fmtGs(Number(r.quote_amount ?? 0))}</p>
            </div>
          </div>
        )}
        <dl className={Array.isArray(r.quote_items) && r.quote_items.length ? "mt-4 grid gap-3" : "mt-5 grid grid-cols-2 gap-3"}>
          <div className={Array.isArray(r.quote_items) && r.quote_items.length ? "hidden" : "rounded-xl border border-mist-200 p-4"}>
            <dt className="text-[12px] font-semibold uppercase tracking-[0.06em] text-graphite-500">{Array.isArray(r.quote_items) && r.quote_items.length ? "Total" : "Valor"}</dt>
            <dd className="h-display mt-1 text-[22px] text-brand" data-testid="proposal-amount">{fmtGs(Number(r.quote_amount ?? 0))}</dd>
          </div>
          <div className="rounded-xl border border-mist-200 p-4">
            <dt className="text-[12px] font-semibold uppercase tracking-[0.06em] text-graphite-500">Plazo de entrega</dt>
            <dd className="h-display mt-1 text-[22px]">{r.quote_days ? `${r.quote_days} días` : "A combinar"}</dd>
          </div>
        </dl>
        {r.quote_notes && (
          <div className="mt-4">
            <p className="text-[13px] font-semibold text-graphite-600">Condiciones</p>
            <p className="mt-1 whitespace-pre-line text-[15px]">{r.quote_notes}</p>
          </div>
        )}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[12px] text-graphite-500">Válido hasta {fmtDate(r.share_expires_at)}.</p>
          <PrintProposal />
        </div>
      </section>

      {r.client_decision ? (
        <section className={`rounded-2xl border p-5 text-center ${r.client_decision === "approved" ? "border-emerald-200 bg-emerald-50" : "border-red-200 bg-red-50"}`} data-testid="proposal-done">
          {r.client_decision === "approved" ? <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-700" aria-hidden="true" /> : <XCircle className="mx-auto h-8 w-8 text-red-700" aria-hidden="true" />}
          <p className="mt-2 font-semibold">{r.client_decision === "approved" ? "Presupuesto aprobado" : "Presupuesto rechazado"}{r.client_decided_at ? ` el ${fmtDate(r.client_decided_at)}` : ""}</p>
          <p className="mt-1 text-sm text-graphite-600">{r.client_decision === "approved" ? "¡Gracias! Nos vamos a comunicar para los próximos pasos." : "Gracias por responder. Si quiere ajustar algo, escríbanos."}</p>
        </section>
      ) : (
        <section className="rounded-2xl border border-mist-200 bg-white p-5 sm:p-6 print:hidden">
          <h2 className="font-semibold">¿Aprueba este presupuesto?</h2>
          <div className="mt-4"><ClientDecisionForm token={token} /></div>
        </section>
      )}
    </Shell>
  );
}
