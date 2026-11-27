"use client";

import Image from "next/image";
import { useState } from "react";
import clsx from "clsx";
import { Camera } from "lucide-react";

/**
 * Fotografia com reserva visual: se o arquivo em /public/images ainda não
 * existir, mostra um bloco grafite discreto em vez de uma imagem quebrada.
 */
export function Photo({
  src,
  alt,
  className,
  priority,
  sizes = "(min-width: 1024px) 50vw, 100vw",
}: {
  src: string;
  alt: string;
  className?: string;
  priority?: boolean;
  sizes?: string;
}) {
  const [failed, setFailed] = useState(false);

  return (
    <div className={clsx("relative overflow-hidden bg-graphite-800", className)}>
      {!failed ? (
        <Image
          src={src}
          alt={alt}
          fill
          priority={priority}
          sizes={sizes}
          className="object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <div
          role="img"
          aria-label={alt}
          className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[linear-gradient(135deg,#25282E,#17191D)] text-graphite-500"
        >
          <Camera className="h-6 w-6" strokeWidth={1.5} aria-hidden="true" />
          <span className="eyebrow text-[10px]">{src.split("/").pop()}</span>
        </div>
      )}
    </div>
  );
}
