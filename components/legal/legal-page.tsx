import Link from "next/link";

/**
 * The card the static content pages - privacy, terms, sources - are built on.
 * It mirrors `AuthShell` so these pages read as part of the same app, but it is
 * a server component: nothing here needs the browser.
 *
 * Body copy is written as plain semantic HTML inside `.legal-prose`, whose
 * typography lives in `globals.css`.
 */
export function LegalPage({
  eyebrow,
  title,
  summary,
  updated,
  children,
}: {
  eyebrow: string;
  title: string;
  summary: React.ReactNode;
  /** Rendered as "Last updated" when the page is a dated legal document. */
  updated?: string;
  children: React.ReactNode;
}) {
  return (
    <main className="min-h-[calc(100dvh-var(--site-footer-h))] w-full bg-[#fcfaf7] px-5 py-8 lg:px-8 lg:py-12">
      <div className="mx-auto w-full max-w-3xl">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8a7f74] transition hover:text-[#db6700]"
        >
          <span aria-hidden="true">&larr;</span> Back to Scholia
        </Link>

        <header className="mt-6">
          <p className="text-xs uppercase tracking-[0.22em] text-[#b06b36]">{eyebrow}</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-[#1d1813]">{title}</h1>
          <div className="mt-3 text-sm leading-6 text-[#6f6458]">{summary}</div>
          {updated ? (
            <p className="mt-4 text-xs uppercase tracking-[0.14em] text-[#9d9285]">
              Last updated {updated}
            </p>
          ) : null}
        </header>

        <div className="legal-prose mt-8 space-y-8">{children}</div>
      </div>
    </main>
  );
}

/** One numbered-feeling section of a legal document. */
export function LegalSection({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-6">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

/**
 * A pull-out for the one or two points a reader should not miss - used
 * sparingly, so it keeps its weight.
 */
export function LegalCallout({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-[#e8d7c6] bg-[#fff8f1] px-4 py-3.5 text-sm leading-6 text-[#7b4b17]">
      {children}
    </div>
  );
}
