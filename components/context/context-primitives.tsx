"use client";

import { formatStructuredTextHtml } from "@/lib/text-format";
import { LoadingRegion, Skeleton, SkeletonCard } from "@/components/skeleton";
import type { ContextTabKey } from "@/lib/types";

/** Shared presentation pieces for the verse context tabs. */

const TAB_LOADING_LABELS: Record<ContextTabKey, string> = {
  lexicon: "Loading word meanings",
  geography: "Loading places",
  history: "Loading historical setting",
  people: "Loading people",
  events: "Loading events",
  crossReferences: "Loading cross references",
};

/**
 * Loading placeholder shaped like the tab it stands in for, so the layout does
 * not jump once the real cards arrive. Each tab names what it is fetching
 * rather than saying "loading", which is the only part a screen reader hears.
 */
export function ContextTabSkeleton({ tab }: { tab: ContextTabKey }) {
  return (
    <LoadingRegion label={TAB_LOADING_LABELS[tab]} className="space-y-3">
      {tab === "geography" ? <Skeleton className="h-56 w-full rounded-[14px]" /> : null}
      {Array.from({ length: tab === "lexicon" ? 2 : 3 }, (_, index) => (
        <SkeletonCard key={index} lines={tab === "lexicon" ? 4 : 2} />
      ))}
    </LoadingRegion>
  );
}

/**
 * `action` is for the case where the thing the reader wanted is not here but is
 * somewhere adjacent - a sibling view, another tab. An empty state that can say
 * where to look next is worth more than one that only reports absence.
 */
export function EmptyContextCard({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-[18px] border border-dashed border-[#e2d8ca] bg-[#fefafb] p-4 text-sm text-[#6f6458]">
      <p className="font-semibold text-[#241d17]">{title}</p>
      <p className="mt-2 leading-6">{description}</p>
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}

export function ContextCard({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-[18px] border border-black/6 bg-[#fcf5f7] ${className}`}>{children}</section>
  );
}

export function Pill({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-[#764a55]">{children}</span>
  );
}

export function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-3 rounded-[14px] border border-black/8 bg-white/70 px-3 py-3">
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7b6d5c]">{title}</p>
      {children}
    </div>
  );
}

/**
 * Renders reference prose. The HTML is produced by `formatStructuredTextHtml`,
 * which escapes the source text before adding its own markup, so nothing from
 * the payload reaches the DOM as live markup.
 */
export function StructuredProse({ text, emptyLabel }: { text: string; emptyLabel: string }) {
  const html = formatStructuredTextHtml(text);

  if (!html) {
    return <p className="mt-2 text-sm text-[#7f7367]">{emptyLabel}</p>;
  }

  return (
    <div
      className="structured-text mt-2 text-sm leading-6 text-[#4a3d30]"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

/** Bracketed citations pulled out of a dictionary or source entry. */
export function ReferenceChips({ references, idPrefix }: { references: string[]; idPrefix: string }) {
  if (references.length === 0) {
    return null;
  }

  return (
    <Panel title="References mentioned">
      <div className="mt-2 flex flex-wrap gap-1.5">
        {references.map((reference) => (
          <span
            key={`${idPrefix}-${reference}`}
            className="rounded-full bg-[#fbf0f3] px-2.5 py-1 text-[11px] font-medium text-[#764a55]"
          >
            {reference}
          </span>
        ))}
      </div>
    </Panel>
  );
}

/**
 * Shown when the API's `meta` totals exceed what was returned, so a partial
 * list is not mistaken for the whole record.
 */
export function TruncationNotice({ shown, total, noun }: { shown: number; total: number | null; noun: string }) {
  if (total === null || total <= shown) {
    return null;
  }

  return (
    <p className="px-1 text-[11px] text-[#8f8171]">
      Showing {shown} of {total} {noun}.
    </p>
  );
}
