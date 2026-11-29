"use client";

import { useEffect, useState, type ComponentProps } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/field";

/** Campo de senha com botão para mostrar/ocultar o que foi digitado. */
export function PasswordInput({ className, ...props }: Omit<ComponentProps<"input">, "type">) {
  const [show, setShow] = useState(false);
  const [es, setEs] = useState(true);
  useEffect(() => setEs(!document.documentElement.lang.toLowerCase().startsWith("pt")), []);
  const label = show ? (es ? "Ocultar contraseña" : "Ocultar senha") : es ? "Mostrar contraseña" : "Mostrar senha";
  return (
    <div className="relative">
      <Input {...props} type={show ? "text" : "password"} className={["pr-12", className].filter(Boolean).join(" ")} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        aria-label={label}
        title={label}
        aria-pressed={show}
        className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-graphite-500 hover:text-graphite"
        data-testid="toggle-password"
      >
        {show ? <EyeOff className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" /> : <Eye className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />}
      </button>
    </div>
  );
}
