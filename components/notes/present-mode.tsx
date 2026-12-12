"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { normalizeNoteHtml } from "@/lib/editor";
import { sanitizeNoteHtml } from "@/lib/sanitize";

const SIZE_KEY = "scholia:preach:size";
const THEME_KEY = "scholia:preach:theme";
const SIZES = [18, 21, 24, 28, 32, 38, 44];

type WakeLockSentinelLike = { release: () => Promise<void> };

function readNumber(key: string, fallback: number): number {
  try {
    const value = Number(window.localStorage.getItem(key));
    return Number.isFinite(value) && value > 0 ? value : fallback;
  } catch {
    return fallback;
  }
}

/**
 * The note as a preacher or reader needs it: large type, nothing to tap by
 * mistake, the screen kept awake, and an optional slow scroll. Everything is
 * already on the page, so it keeps working if the connection drops mid-sermon.
 */
export function PresentMode({
  title,
  content,
  onClose,
}: {
  title: string;
  content: string;
  onClose: () => void;
}) {
  const [sizeIndex, setSizeIndex] = useState(() => {
    const stored = readNumber(SIZE_KEY, 3);
    return Math.min(SIZES.length - 1, Math.max(0, stored));
  });
  const [dark, setDark] = useState(() => {
    try {
      return window.localStorage.getItem(THEME_KEY) === "dark";
    } catch {
      return false;
    }
  });
  const [scrollSpeed, setScrollSpeed] = useState(0);
  const [startedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [chromeVisible, setChromeVisible] = useState(true);
  const scrollerRef = useRef<HTMLDivElement>(null);

  const html = useMemo(() => sanitizeNoteHtml(normalizeNoteHtml(content)), [content]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SIZE_KEY, String(sizeIndex));
      window.localStorage.setItem(THEME_KEY, dark ? "dark" : "light");
    } catch {
      // Preferences are a nicety.
    }
  }, [sizeIndex, dark]);

  // Keep the screen on while preaching, where the browser allows it.
  useEffect(() => {
    let sentinel: WakeLockSentinelLike | null = null;
    let cancelled = false;
    const nav = navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<WakeLockSentinelLike> } };

    const acquire = () => {
      nav.wakeLock
        ?.request("screen")
        .then((lock) => {
          if (cancelled) void lock.release();
          else sentinel = lock;
        })
        .catch(() => {
          // Denied or unsupported: the screen may dim, nothing else changes.
        });
    };

    acquire();
    const onVisible = () => document.visibilityState === "visible" && acquire();
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      void sentinel?.release();
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Auto-scroll, in pixels per second.
  useEffect(() => {
    if (!scrollSpeed) return;
    let frame = 0;
    let last = performance.now();
    let carry = 0;
    const step = (time: number) => {
      const scroller = scrollerRef.current;
      if (scroller) {
        carry += ((time - last) / 1000) * scrollSpeed * 12;
        const whole = Math.floor(carry);
        if (whole > 0) {
          scroller.scrollTop += whole;
          carry -= whole;
        }
      }
      last = time;
      frame = window.requestAnimationFrame(step);
    };
    frame = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(frame);
  }, [scrollSpeed]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "+" || event.key === "=") setSizeIndex((index) => Math.min(SIZES.length - 1, index + 1));
      if (event.key === "-") setSizeIndex((index) => Math.max(0, index - 1));
      if (event.key === " " && scrollerRef.current) {
        event.preventDefault();
        scrollerRef.current.scrollBy({ top: scrollerRef.current.clientHeight * 0.8 * (event.shiftKey ? -1 : 1), behavior: "smooth" });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Lock the page behind.
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  const elapsed = Math.floor((now - startedAt) / 1000);
  const clock = `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, "0")}`;

  const button = dark
    ? "border-white/15 bg-white/5 text-line hover:bg-white/12"
    : "border-line-strong bg-surface text-ink-2 hover:bg-sunken";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Preach: ${title}`}
      className={`fixed inset-0 z-[60] flex flex-col ${dark ? "present-dark bg-ink text-paper" : "bg-surface text-ink"}`}
    >
      <div
        className={`flex flex-wrap items-center gap-2 border-b px-4 py-2.5 transition-opacity sm:px-6 ${
          dark ? "border-white/10" : "border-line"
        } ${chromeVisible ? "opacity-100" : "pointer-events-none opacity-0"}`}
      >
        <p className="mr-auto min-w-0 truncate text-sm font-semibold">{title || "Untitled Note"}</p>
        <span className={`rounded-full px-2.5 py-1 font-mono text-xs ${dark ? "bg-white/8" : "bg-sunken"}`} title="Time since you opened Preach">
          {clock}
        </span>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => setSizeIndex((index) => Math.max(0, index - 1))} className={`h-8 w-8 rounded-full border text-sm ${button}`} aria-label="Smaller text">
            A−
          </button>
          <button type="button" onClick={() => setSizeIndex((index) => Math.min(SIZES.length - 1, index + 1))} className={`h-8 w-8 rounded-full border text-base font-semibold ${button}`} aria-label="Larger text">
            A+
          </button>
        </div>
        <label className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${button}`}>
          Scroll
          <select
            value={scrollSpeed}
            onChange={(event) => setScrollSpeed(Number(event.target.value))}
            className="bg-transparent outline-none"
            aria-label="Auto-scroll speed"
          >
            <option value={0}>Off</option>
            <option value={1}>Slow</option>
            <option value={2}>Medium</option>
            <option value={4}>Fast</option>
          </select>
        </label>
        <button type="button" onClick={() => setDark((value) => !value)} className={`rounded-full border px-3 py-1 text-xs font-medium ${button}`}>
          {dark ? "Light" : "Dark"}
        </button>
        <button type="button" onClick={() => setChromeVisible(false)} className={`rounded-full border px-3 py-1 text-xs font-medium ${button}`} title="Hide these controls; tap the top of the screen to bring them back">
          Hide bar
        </button>
        <button type="button" onClick={onClose} className="rounded-full bg-rubric px-3.5 py-1 text-xs font-medium text-white hover:bg-rubric-2">
          Done
        </button>
      </div>

      {!chromeVisible ? (
        <button
          type="button"
          aria-label="Show controls"
          onClick={() => setChromeVisible(true)}
          className="absolute inset-x-0 top-0 z-10 h-12"
        />
      ) : null}

      <div ref={scrollerRef} className="min-h-0 flex-1 overflow-y-auto" onDoubleClick={() => setChromeVisible(true)}>
        <article className="mx-auto w-full max-w-[44em] px-5 pb-[40vh] pt-8 sm:px-10" style={{ fontSize: SIZES[sizeIndex] }}>
          <h1 className="mb-6 text-[1.6em] font-semibold leading-tight tracking-tight">{title || "Untitled Note"}</h1>
          <div className="scholia-blocks present-blocks" dangerouslySetInnerHTML={{ __html: html }} />
        </article>
      </div>
    </div>
  );
}
