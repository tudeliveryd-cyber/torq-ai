import { MessageCircle } from "lucide-react";
import { supportWhatsapp } from "@/lib/support";

/** Botão fixo de WhatsApp no site público (número oficial em lib/support.ts). */
export function WhatsAppButton({ label, message }: { label: string; message: string }) {
  const number = supportWhatsapp();
  if (!number) return null;
  return (
    <a
      href={`https://wa.me/${number}?text=${encodeURIComponent(message)}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      title={label}
      data-testid="whatsapp-float"
      className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] right-4 z-40 inline-flex h-14 w-14 items-center justify-center rounded-full bg-[#1FA855] text-white shadow-[0_8px_24px_rgba(0,0,0,.35)] ring-2 ring-white/20 transition-transform hover:scale-105 sm:bottom-6 sm:right-6"
    >
      <MessageCircle className="h-7 w-7" strokeWidth={1.75} aria-hidden="true" />
    </a>
  );
}
