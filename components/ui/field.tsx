import clsx from "clsx";
import type { ComponentProps, ReactNode } from "react";

export const inputClass =
  "h-11 w-full rounded-lg border border-mist-200 bg-white px-3 text-[15px] text-graphite outline-none transition-colors placeholder:text-graphite-500 focus:border-brand disabled:bg-mist disabled:text-graphite-500 aria-[invalid=true]:border-red-500";

export function Field({
  label,
  hint,
  optional,
  children,
  className,
}: {
  label: string;
  hint?: string;
  optional?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={clsx("block", className)}>
      <span className="mb-1.5 flex items-baseline justify-between text-sm font-medium text-graphite">
        {label}
        {optional && <span className="text-xs font-normal text-graphite-500">{optional}</span>}
      </span>
      {children}
      {hint && <span className="mt-1.5 block text-xs text-graphite-500">{hint}</span>}
    </label>
  );
}

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={clsx(inputClass, className)} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={clsx(inputClass, "appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 20 20%22 fill=%22none%22 stroke=%22%236B717C%22 stroke-width=%221.75%22><path d=%22m6 8 4 4 4-4%22/></svg>')] bg-[length:18px] bg-[right_0.75rem_center] bg-no-repeat pr-10", className)} {...props} />;
}

export function Alert({ tone = "error", children }: { tone?: "error" | "success" | "info"; children: ReactNode }) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      data-alert={tone}
      className={clsx(
        "rounded-lg border px-4 py-3 text-sm leading-relaxed",
        tone === "error" && "border-red-200 bg-red-50 text-red-800",
        tone === "success" && "border-emerald-200 bg-emerald-50 text-emerald-800",
        tone === "info" && "border-mist-200 bg-mist text-graphite-600",
      )}
    >
      {children}
    </div>
  );
}
