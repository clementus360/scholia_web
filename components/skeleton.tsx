"use client";

/**
 * Placeholder blocks shown while data is in flight.
 *
 * The blocks themselves are `aria-hidden` and the announcement lives on the
 * surrounding `LoadingRegion`, so assistive tech hears "Loading people" once
 * rather than reading out a wall of empty boxes. The pulse is behind
 * `motion-safe:` so it disappears for anyone who has asked for reduced motion.
 */
export function Skeleton({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`block rounded-md bg-[#ece3d7] motion-safe:animate-pulse ${className}`}
    />
  );
}

// Tapering widths so a run of lines reads as prose rather than a solid slab.
const LINE_WIDTHS = ["w-full", "w-11/12", "w-9/12", "w-10/12", "w-8/12"];

export function SkeletonLines({
  count = 3,
  className = "",
}: {
  count?: number;
  className?: string;
}) {
  return (
    <div className={`space-y-2 ${className}`}>
      {Array.from({ length: count }, (_, index) => (
        <Skeleton key={index} className={`h-3 ${LINE_WIDTHS[index % LINE_WIDTHS.length]}`} />
      ))}
    </div>
  );
}

/**
 * Wraps a group of skeletons with the single announcement for the region.
 * `aria-busy` lets a screen reader know the content is still settling.
 */
export function LoadingRegion({
  label,
  className = "",
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div role="status" aria-busy="true" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

/** A card-shaped placeholder matching the context tabs' `ContextCard`. */
export function SkeletonCard({ lines = 3, className = "" }: { lines?: number; className?: string }) {
  return (
    <div className={`rounded-[18px] border border-black/6 bg-[#fff8f2] p-4 ${className}`}>
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-5 w-16 rounded-full" />
      </div>
      <Skeleton className="mt-3 h-4 w-2/5" />
      <SkeletonLines count={lines} className="mt-3" />
    </div>
  );
}
