import Image from "next/image";
import clsx from "clsx";

/** Captura real do sistema dentro de uma moldura de celular (site). */
export function PhoneShot({ src, alt, className, priority }: { src: string; alt: string; className?: string; priority?: boolean }) {
  return (
    <div className={clsx("relative rounded-[2.1rem] bg-[#0E0E12] p-[7px] shadow-[0_30px_70px_rgba(0,0,0,.55)] ring-1 ring-white/15", className)}>
      <span className="absolute left-1/2 top-[13px] z-10 h-[5px] w-14 -translate-x-1/2 rounded-full bg-black/80" aria-hidden="true" />
      <div className="overflow-hidden rounded-[1.7rem] bg-white">
        <Image src={src} alt={alt} width={640} height={1247} priority={priority} sizes="(min-width: 1024px) 270px, 46vw" className="block h-auto w-full" />
      </div>
    </div>
  );
}
