"use client";

import { useEffect, useRef, useState } from "react";
import { fetchPassage } from "@/lib/bible";
import { findReferenceMatches } from "@/lib/reference";
import { printNote } from "@/lib/export";

type Popover = {
  osisId: string;
  label: string;
  rect: DOMRect;
  text: string | null;
  error: string | null;
};

/**
 * A published note's body. The HTML arrives sanitized from the server; once in
 * the browser, references written in the prose become buttons that show the
 * verse, so a reader never has to leave the page to look one up.
 */
export function PublicNoteBody({ html }: { html: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [popover, setPopover] = useState<Popover | null>(null);

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: (node) =>
        node.parentElement?.closest(".verse-quote, a, code, pre, button")
          ? NodeFilter.FILTER_REJECT
          : NodeFilter.FILTER_ACCEPT,
    });

    const textNodes: Text[] = [];
    while (walker.nextNode()) textNodes.push(walker.currentNode as Text);

    for (const node of textNodes) {
      const text = node.textContent ?? "";
      const matches = findReferenceMatches(text);
      if (matches.length === 0) continue;

      const fragment = document.createDocumentFragment();
      let cursor = 0;
      for (const match of matches) {
        if (match.start > cursor) fragment.append(text.slice(cursor, match.start));
        const button = document.createElement("button");
        button.type = "button";
        button.className = "public-ref";
        button.dataset.osis = match.osisId;
        button.dataset.label = match.label;
        button.textContent = text.slice(match.start, match.end);
        fragment.append(button);
        cursor = match.end;
      }
      if (cursor < text.length) fragment.append(text.slice(cursor));
      node.replaceWith(fragment);
    }
  }, [html]);

  const open = (button: HTMLElement) => {
    const osisId = button.dataset.osis;
    const label = button.dataset.label ?? "";
    if (!osisId) return;
    const rect = button.getBoundingClientRect();
    setPopover({ osisId, label, rect, text: null, error: null });
    fetchPassage(osisId)
      .then((passage) =>
        setPopover((current) =>
          current?.osisId === osisId
            ? { ...current, text: passage.verses.map((verse) => verse.text).join(" ") }
            : current,
        ),
      )
      .catch(() =>
        setPopover((current) =>
          current?.osisId === osisId ? { ...current, error: "This passage could not be loaded." } : current,
        ),
      );
  };

  useEffect(() => {
    if (!popover) return;
    const close = () => setPopover(null);
    window.addEventListener("scroll", close, { passive: true });
    window.addEventListener("resize", close);
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", close);
      window.removeEventListener("resize", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [popover]);

  const width = 320;
  const left = popover
    ? Math.min(Math.max(12, popover.rect.left + popover.rect.width / 2 - width / 2), window.innerWidth - width - 12)
    : 0;
  const below = popover ? popover.rect.bottom + 8 : 0;
  const placeAbove = popover ? below + 180 > window.innerHeight : false;

  return (
    <>
      <div
        ref={containerRef}
        className="scholia-blocks public-blocks"
        onClick={(event) => {
          const target = (event.target as HTMLElement).closest<HTMLElement>(".public-ref");
          if (target) open(target);
        }}
        onMouseOver={(event) => {
          const target = (event.target as HTMLElement).closest<HTMLElement>(".public-ref");
          if (target && window.matchMedia("(hover: hover)").matches && popover?.osisId !== target.dataset.osis) {
            open(target);
          }
        }}
        dangerouslySetInnerHTML={{ __html: html }}
      />

      {popover ? (
        <>
          <div className="fixed inset-0 z-40" aria-hidden="true" onClick={() => setPopover(null)} />
          <div
            role="dialog"
            aria-label={popover.label}
            className="fixed z-50 rounded-2xl border border-line bg-surface p-4 shadow-pop"
            style={{
              width,
              left,
              ...(placeAbove ? { bottom: window.innerHeight - popover.rect.top + 8 } : { top: below }),
            }}
          >
            <p className="text-xs font-semibold text-rubric">{popover.label}</p>
            <p className="mt-1.5 max-h-48 overflow-y-auto font-serif text-[16px] leading-6 text-ink">
              {popover.error ?? popover.text ?? "Loading…"}
            </p>
            <p className="mt-2 text-xs text-ink-3">Berean Standard Bible</p>
          </div>
        </>
      ) : null}
    </>
  );
}

/** Copy, WhatsApp and print, for readers of a published note. */
export function PublicNoteActions({ title, content, byline }: { title: string; content: string; byline: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // The address bar still has it.
    }
  };

  const share = async () => {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch {
        // Cancelled, or unsupported: fall through to WhatsApp.
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(`${title}\n${url}`)}`, "_blank", "noopener,noreferrer");
  };

  const button =
    "inline-flex h-9 items-center rounded-full border border-line-strong bg-surface px-4 text-sm font-medium text-ink transition hover:border-ink";

  return (
    <div className="flex flex-wrap gap-2 print:hidden">
      <button type="button" onClick={() => void share()} className={button}>
        Share
      </button>
      <button type="button" onClick={() => void copy()} className={button}>
        {copied ? "Link copied" : "Copy link"}
      </button>
      <button
        type="button"
        onClick={() => printNote({ title, content, byline }, window.location.href)}
        className={button}
      >
        Print or PDF
      </button>
    </div>
  );
}
