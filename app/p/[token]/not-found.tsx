import Link from "next/link";

export default function PublicNoteNotFound() {
  return (
    <main className="flex min-h-[calc(100dvh-var(--site-footer-h))] w-full items-center justify-center bg-paper px-5">
      <section className="w-full max-w-md text-center">
        <p className="text-xs font-medium text-ink-3">Not available</p>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-ink">This note is not published</h1>
        <p className="mt-2 text-sm leading-6 text-ink-2">
          The link may be mistyped, or the author has unpublished it.
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex rounded-full bg-rubric px-5 py-2 text-sm font-semibold text-on-fill hover:bg-rubric-2"
        >
          Go to Scholia
        </Link>
      </section>
    </main>
  );
}
