"use client";

import Link from "next/link";
import { useAuth } from "@/components/auth-provider";

const PILL = "inline-flex items-center justify-center rounded-full font-medium transition";
const SIZES = { sm: "h-9 px-4 text-sm", lg: "h-12 px-6 text-[15px]" } as const;

/**
 * The page's one action. Signed in: a way back to the notes. Signed out:
 * start writing, with a quieter second choice beside it.
 */
export function LandingCta({
  size = "lg",
  tone = "light",
  secondary = "sign-in",
}: {
  size?: keyof typeof SIZES;
  /** `dark` for use on a deep rubric panel. */
  tone?: "light" | "dark";
  /** What sits beside the main button when signed out. */
  secondary?: "sign-in" | "how" | "none";
}) {
  const { status } = useAuth();

  const primary = tone === "dark" ? "bg-on-rubric-deep text-rubric-deep hover:bg-on-rubric-deep/90" : "bg-rubric text-paper hover:bg-rubric-2";
  const quiet =
    tone === "dark"
      ? "border border-on-rubric-deep/30 text-on-rubric-deep hover:border-on-rubric-deep"
      : "border border-line-strong bg-surface text-ink hover:border-ink";

  if (status === "signed-in") {
    return (
      <Link href="/notes" className={`${PILL} ${SIZES[size]} ${primary}`}>
        Open your notes
      </Link>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <Link href="/sign-up" className={`${PILL} ${SIZES[size]} ${primary}`}>
        Start writing, free
      </Link>
      {secondary === "sign-in" ? (
        <Link href="/sign-in" className={`${PILL} ${SIZES[size]} ${quiet}`}>
          Sign in
        </Link>
      ) : null}
      {secondary === "how" ? (
        <a href="#how" className={`${PILL} ${SIZES[size]} ${quiet}`}>
          See how it works
        </a>
      ) : null}
    </div>
  );
}

/** Header actions: a text link to sign in, and the main button. */
export function HeaderActions() {
  const { status } = useAuth();

  if (status === "signed-in") {
    return (
      <Link href="/notes" className={`${PILL} ${SIZES.sm} bg-rubric text-paper hover:bg-rubric-2`}>
        Open your notes
      </Link>
    );
  }

  return (
    <div className="flex items-center gap-1">
      <Link
        href="/sign-in"
        className="hidden h-9 items-center rounded-full px-4 text-sm font-medium text-ink-2 transition hover:text-ink sm:inline-flex"
      >
        Sign in
      </Link>
      <Link href="/sign-up" className={`${PILL} ${SIZES.sm} bg-rubric text-paper hover:bg-rubric-2`}>
        Start writing
      </Link>
    </div>
  );
}
