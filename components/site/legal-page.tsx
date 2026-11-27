import type { LegalDoc } from "@/lib/legal/content";

export function LegalPage({ doc, updated }: { doc: LegalDoc; updated: string }) {
  return (
    <section className="bg-mist">
      <div className="container py-14 sm:py-20">
        <article className="mx-auto max-w-3xl rounded-xl border border-mist-200 bg-white p-6 sm:p-12">
          <h1 className="h-display text-3xl sm:text-4xl">{doc.title}</h1>
          <p className="mt-2 text-sm text-graphite-500">{updated}</p>
          <p className="mt-6 leading-relaxed text-graphite-600">{doc.intro}</p>
          {doc.sections.map((s) => {
            const blocks: (string | string[])[] = [];
            for (const p of s.p) {
              if (p.startsWith("• ")) {
                const last = blocks[blocks.length - 1];
                if (Array.isArray(last)) last.push(p.slice(2));
                else blocks.push([p.slice(2)]);
              } else blocks.push(p);
            }
            return (
              <section key={s.h} className="mt-10">
                <h2 className="text-lg font-semibold">{s.h}</h2>
                {blocks.map((b, i) =>
                  Array.isArray(b) ? (
                    <ul key={i} className="mt-3 list-disc space-y-1.5 pl-5 leading-relaxed text-graphite-600 marker:text-graphite-400">
                      {b.map((li) => <li key={li}>{li}</li>)}
                    </ul>
                  ) : (
                    <p key={i} className="mt-3 leading-relaxed text-graphite-600">{b}</p>
                  ),
                )}
              </section>
            );
          })}
        </article>
      </div>
    </section>
  );
}
