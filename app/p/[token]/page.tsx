import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Wordmark } from "@/components/auth/auth-ui";
import { PublicNoteActions, PublicNoteBody } from "@/components/public/public-note-body";
import { fetchPublicNote } from "@/lib/public-api";
import { sanitizeNoteHtml } from "@/lib/sanitize";
import { formatReferenceLabel } from "@/lib/reference";

type Props = { params: Promise<{ token: string }> };

function plainText(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token } = await params;
  const note = await fetchPublicNote(token).catch(() => null);

  if (!note) {
    return { title: "Note not found - Scholia", robots: { index: false } };
  }

  const title = note.title || "Untitled note";
  const text = plainText(note.content);
  const description = text.length > 180 ? `${text.slice(0, 177)}…` : text || "A note written with Scholia.";

  return {
    title: `${title}${note.owner_name ? ` - ${note.owner_name}` : ""} | Scholia`,
    description,
    openGraph: {
      title,
      description,
      type: "article",
      publishedTime: note.published_at,
      modifiedTime: note.updated_at,
      authors: note.owner_name ? [note.owner_name] : undefined,
      siteName: "Scholia",
    },
    twitter: { card: "summary", title, description },
  };
}

export default async function PublicNotePage({ params }: Props) {
  const { token } = await params;

  let note: Awaited<ReturnType<typeof fetchPublicNote>>;
  try {
    note = await fetchPublicNote(token);
  } catch {
    // The API is down or unreachable: say so, rather than a bare error page.
    return <Unavailable />;
  }

  if (!note) {
    notFound();
  }

  const html = sanitizeNoteHtml(note.content);
  const title = note.title || "Untitled note";
  const updated = new Intl.DateTimeFormat("en", { day: "numeric", month: "long", year: "numeric" }).format(
    new Date(note.updated_at || note.published_at),
  );
  const byline = [note.owner_name ? `By ${note.owner_name}` : null, updated].filter(Boolean).join(" · ");
  const passages = Array.from(new Set(note.verse_ids)).slice(0, 12);

  return (
    <main className="min-h-[calc(100dvh-var(--site-footer-h))] w-full bg-surface">
      <header className="mx-auto flex h-20 w-full max-w-5xl items-center justify-between px-5 sm:px-8 print:hidden">
        <Wordmark />
        <Link
          href="/sign-up"
          className="inline-flex h-9 items-center rounded-full border border-line-strong px-4 text-sm font-medium text-ink transition hover:border-ink"
        >
          Write your own
        </Link>
      </header>

      <article className="mx-auto w-full max-w-[44rem] px-5 pb-20 pt-10 sm:pt-16">
        <p className="text-sm text-ink-3">{byline}</p>
        <h1 className="mt-3 text-[2.5rem] font-semibold leading-[1.05] tracking-[-0.035em] text-balance text-ink sm:text-[3.25rem]">
          {title}
        </h1>

        {passages.length > 0 ? (
          <p className="mt-5 flex flex-wrap gap-1.5">
            {passages.map((id) => (
              <span key={id} className="rounded-full bg-sunken px-3 py-1 text-[13px] font-medium text-ink-2">
                {formatReferenceLabel(id)}
              </span>
            ))}
          </p>
        ) : null}

        <div className="mt-8 border-y border-line py-4">
          <PublicNoteActions title={title} content={html} byline={byline} />
        </div>

        <div className="public-article mt-10">
          <PublicNoteBody html={html} />
        </div>

        <aside className="mt-16 flex flex-col gap-5 rounded-3xl bg-sunken p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8 print:hidden">
          <div>
            <p className="text-lg font-semibold tracking-tight">Written with Scholia</p>
            <p className="mt-1 max-w-sm text-[15px] leading-6 text-ink-2">
              A free place to write sermons and Bible studies, with Scripture beside every word.
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex h-11 shrink-0 items-center justify-center rounded-full bg-rubric px-5 text-[15px] font-medium text-paper transition hover:bg-rubric-2"
          >
            See how it works
          </Link>
        </aside>
      </article>
    </main>
  );
}

function Unavailable() {
  return (
    <main className="flex min-h-[calc(100dvh-var(--site-footer-h))] w-full items-center justify-center bg-paper px-5">
      <section className="w-full max-w-md text-center">
        <p className="text-xs font-medium text-ink-3">Temporarily unavailable</p>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-ink">This note could not be loaded</h1>
        <p className="mt-2 text-sm leading-6 text-ink-2">Nothing is wrong with the link. Try again in a minute.</p>
      </section>
    </main>
  );
}
