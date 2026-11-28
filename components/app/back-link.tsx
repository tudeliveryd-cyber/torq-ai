import Link from "@/components/app/app-link";
import { ArrowLeft } from "lucide-react";

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1.5 text-sm text-graphite-600 hover:text-graphite">
      <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
      {label}
    </Link>
  );
}
