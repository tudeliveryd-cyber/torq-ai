import { Database } from "lucide-react";
import type { Dictionary } from "@/lib/i18n/dictionaries/pt";

export function NotConfigured({ t }: { t: Dictionary["auth"] }) {
  return (
    <div className="rounded-lg border border-mist-200 bg-mist p-5">
      <Database className="h-5 w-5 text-graphite-600" strokeWidth={1.75} aria-hidden="true" />
      <p className="mt-3 text-sm font-semibold">{t.notConfigured.title}</p>
      <p className="mt-1.5 text-sm leading-relaxed text-graphite-600">{t.notConfigured.text}</p>
    </div>
  );
}
