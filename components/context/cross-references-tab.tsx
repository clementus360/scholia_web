"use client";

import { memo, useMemo } from "react";
import type { ContextCounts, NormalizedCrossReference } from "@/lib/types";
import { ContextCard, EmptyContextCard, TruncationNotice } from "@/components/context/context-primitives";

type BookGroup = {
  book: string;
  bookName: string;
  references: NormalizedCrossReference[];
};

/**
 * References arrive already deduplicated and in canonical order, so grouping is
 * a single pass: a new group starts wherever the book changes.
 */
function groupByBook(references: NormalizedCrossReference[]): BookGroup[] {
  const groups: BookGroup[] = [];

  for (const reference of references) {
    const last = groups[groups.length - 1];

    if (last && last.book === reference.book) {
      last.references.push(reference);
      continue;
    }

    groups.push({
      book: reference.book,
      bookName: reference.bookName || "Other references",
      references: [reference],
    });
  }

  return groups;
}

function CrossReferencesTabComponent({
  crossReferences,
  counts,
  onSelectReference,
}: {
  crossReferences: NormalizedCrossReference[];
  counts: ContextCounts;
  onSelectReference?: (osisId: string) => void;
}) {
  const groups = useMemo(() => groupByBook(crossReferences), [crossReferences]);

  if (crossReferences.length === 0) {
    return (
      <EmptyContextCard
        title="No cross references"
        description="This verse does not currently have linked cross references."
      />
    );
  }

  return (
    <div className="space-y-3">
      <TruncationNotice
        shown={crossReferences.length}
        total={counts.crossReferences}
        noun="cross references"
      />

      {groups.map((group) => (
        <ContextCard key={group.book || group.bookName} className="p-4">
          <p className="text-[11px] uppercase tracking-[0.2em] text-[#a58d73]">{group.bookName}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {group.references.map((reference) => {
              // Unparsed ids cannot be loaded as a passage, so they are shown
              // as plain text rather than as a dead button.
              if (!reference.isResolved || !onSelectReference) {
                return (
                  <span
                    key={reference.osisId}
                    className="rounded-full bg-white px-3 py-1.5 text-xs font-medium text-[#7b6045]"
                  >
                    {reference.label}
                  </span>
                );
              }

              return (
                <button
                  key={reference.osisId}
                  type="button"
                  onClick={() => onSelectReference(reference.osisId)}
                  title={`Load ${reference.label}`}
                  className="rounded-full bg-white px-3 py-1.5 text-xs font-medium text-[#7b6045] transition hover:bg-[#db6700] hover:text-white"
                >
                  {reference.label}
                </button>
              );
            })}
          </div>
        </ContextCard>
      ))}
    </div>
  );
}

export const CrossReferencesTab = memo(CrossReferencesTabComponent);
