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
        if (active) router.replace(`/?note=${note.id}`);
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
      <section className="w-full max-w-md rounded-[24px] border border-black/8 bg-white p-6 shadow-[0_14px_34px_rgba(71,14,28,0.12)]">
        <p className="text-xs uppercase tracking-[0.22em] text-[#892a42]">Shared note</p>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-[#1d1813]">This link did not work</h1>
        <p role="alert" className="mt-3 text-sm leading-6 text-[#6f6458]">
          {error} Ask the person who shared it for a new link.
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex w-full items-center justify-center rounded-xl bg-[#8f1b38] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#7d1831]"
        >
          Go to my notes
        </Link>
      </section>
    </main>
  );
}
