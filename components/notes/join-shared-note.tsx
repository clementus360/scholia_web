"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthSplash } from "@/components/auth/auth-ui";
import { joinShareLink } from "@/lib/scholia";

export function JoinSharedNote({ token }: { token: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    joinShareLink(token)
      .then((note) => {
        if (active) router.replace(`/notes?note=${note.id}`);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "This share link could not be opened.");
      });
    return () => {
      active = false;
    };
  }, [router, token]);

  if (!error) {
    return <AuthSplash label="Opening shared note..." />;
  }

  return (
    <main className="flex min-h-[calc(100dvh-var(--site-footer-h))] w-full items-center justify-center px-4 py-6">
      <section className="w-full max-w-md rounded-3xl border border-line bg-surface p-6 shadow-pop">
        <p className="text-xs font-medium text-ink-3">Shared note</p>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-ink">This link did not work</h1>
        <p role="alert" className="mt-3 text-sm leading-6 text-ink-2">
          {error} Ask the person who shared it for a new link.
        </p>
        <Link
          href="/notes"
          className="mt-5 inline-flex w-full items-center justify-center rounded-xl bg-rubric px-4 py-2.5 text-sm font-semibold text-on-fill transition hover:bg-rubric-2"
        >
          Go to my notes
        </Link>
      </section>
    </main>
  );
}
