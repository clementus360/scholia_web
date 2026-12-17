"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { normalizeNoteHtml } from "@/lib/editor";
import { sanitizeNoteHtml } from "@/lib/sanitize";
import { isDarkNow } from "@/lib/theme";

const SIZE_KEY = "scholia:preach:size";
const THEME_KEY = "scholia:preach:theme";
const SPEED_KEY = "scholia:preach:speed";
const TARGET_KEY = "scholia:preach:target";
const POSITION_KEY = "scholia:preach:position:";

const SIZES = [18, 21, 24, 28, 32, 38, 44];
/** Must match `.scholia-blocks` line-height in globals.css. */
const LINE_HEIGHT = 1.75;
/**
 * Auto-scroll speeds in lines per minute, not pixels, so the pace you read at
 * holds when you change the text size. Speech runs about 130-160 words a
 * minute; at the default size a line is 8-10 words, so the middle of the range
 * (15-18) is a normal speaking pace.
 */
const SPEEDS = [6, 9, 12, 15, 18, 22, 26, 30, 35, 40];
const TARGETS = [0, 10, 15, 20, 25, 30, 35, 40, 45, 50, 60];
/** Reopening within this window picks up where you left off. */
const RESUME_WINDOW_MS = 12 * 60 * 60 * 1000;
/** A screenful forward leaves this much of the old screen visible, to keep your place. */
const PAGE_FRACTION = 0.8;

type Anchor = { index: number; ratio: number };
type Heading = { element: HTMLElement; text: string; level: number };
type Panel = "outline" | "timer" | "display" | null;
type Notice = { text: string; action?: { label: string; run: () => void } } | null;
type WakeLockSentinelLike = { release: () => Promise<void>; addEventListener?: (type: "release", listener: () => void) => void };

function readNumber(key: string, fallback: number): number {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return fallback;
    const value = Number(raw);
    return Number.isFinite(value) ? value : fallback;
  } catch {
    return fallback;
  }
}

function writeValue(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Preferences are a nicety.
  }
}

function clampIndex(value: number, length: number) {
  return Math.min(length - 1, Math.max(0, Math.round(value)));
}

function formatDuration(ms: number) {
  const total = Math.floor(Math.abs(ms) / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, "0");
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}` : `${minutes}:${seconds}`;
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Top of an element in the scroller's content coordinates. */
function contentTop(element: HTMLElement, scroller: HTMLElement) {
  return element.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
}

/**
 * Which block sits at the top of the screen, and how far into it. Index -1 is
 * the title above the first block, so being at the very top stays the very top.
 */
function readAnchor(scroller: HTMLElement, blocks: HTMLElement): Anchor {
  const children = Array.from(blocks.children) as HTMLElement[];
  const line = scroller.scrollTop;
  if (!children.length || line < contentTop(children[0], scroller)) return { index: -1, ratio: 0 };
  for (let index = 0; index < children.length; index += 1) {
    const top = contentTop(children[index], scroller);
    const height = children[index].offsetHeight || 1;
    if (top + height > line) return { index, ratio: Math.max(0, Math.min(1, (line - top) / height)) };
  }
  return { index: Math.max(0, children.length - 1), ratio: 0 };
}

function applyAnchor(scroller: HTMLElement, blocks: HTMLElement, anchor: Anchor) {
  if (anchor.index < 0) {
    scroller.scrollTop = 0;
    return;
  }
  const element = blocks.children[anchor.index] as HTMLElement | undefined;
  if (!element) return;
  scroller.scrollTop = contentTop(element, scroller) + anchor.ratio * element.offsetHeight;
}

function isInteractive(target: EventTarget | null) {
  return target instanceof Element && Boolean(target.closest("a, button, input, select, textarea, label, summary"));
}

/**
 * The note as a preacher needs it at the pulpit: large type at a glanceable
 * line length, a clicker or a tap to move on, an outline to jump between
 * points, auto-scroll that stops the moment you touch it, a sermon timer, and
 * the screen kept awake. Everything is already on the page, so it keeps
 * working if the connection drops mid-sermon.
 */
export function PresentMode({
  noteId,
  title,
  content,
  onClose,
}: {
  noteId: string | number;
  title: string;
  content: string;
  onClose: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const blocksRef = useRef<HTMLDivElement>(null);
  const articleRef = useRef<HTMLElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);

  const [sizeIndex, setSizeIndex] = useState(() => clampIndex(readNumber(SIZE_KEY, 3), SIZES.length));
  // Preach follows the app's theme until you flip it here; after that it
  // remembers your choice for Preach on this device.
  const [dark, setDark] = useState(() => {
    try {
      const stored = window.localStorage.getItem(THEME_KEY);
      if (stored === "dark" || stored === "light") return stored === "dark";
    } catch {
      // Fall through to the app's theme.
    }
    return isDarkNow();
  });
  const [speedIndex, setSpeedIndex] = useState(() => clampIndex(readNumber(SPEED_KEY, 3), SPEEDS.length));
  const [targetMinutes, setTargetMinutes] = useState(() => {
    const stored = readNumber(TARGET_KEY, 0);
    return TARGETS.includes(stored) ? stored : 0;
  });
  const [playing, setPlaying] = useState(false);
  const [autoScrollUsed, setAutoScrollUsed] = useState(false);
  const [chromeVisible, setChromeVisible] = useState(true);
  const [panel, setPanel] = useState<Panel>(null);
  const [blackout, setBlackout] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [headings, setHeadings] = useState<Heading[]>([]);
  const [currentHeading, setCurrentHeading] = useState(-1);
  const [wakeLock, setWakeLock] = useState<"pending" | "on" | "unavailable">(() =>
    typeof navigator !== "undefined" && "wakeLock" in navigator ? "pending" : "unavailable",
  );
  const [wakeNoteDismissed, setWakeNoteDismissed] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [fullscreenSupported] = useState(() => typeof document !== "undefined" && Boolean(document.fullscreenEnabled));

  // Timer: accumulated time from earlier runs, plus the current run if any.
  const [timerRunningSince, setTimerRunningSince] = useState<number | null>(null);
  const [timerBanked, setTimerBanked] = useState(0);
  const timerTouchedRef = useRef(false);
  const [now, setNow] = useState(() => Date.now());

  const fontSize = SIZES[sizeIndex];
  const html = useMemo(() => sanitizeNoteHtml(normalizeNoteHtml(content)), [content]);
  const lastAnchorRef = useRef<Anchor>({ index: -1, ratio: 0 });
  const pendingAnchorRef = useRef<Anchor | null>(null);
  const pendingScreenTopRef = useRef<number | null>(null);
  const pointerRef = useRef<{ x: number; y: number; time: number; pausedPlayback: boolean } | null>(null);

  const elapsed = timerBanked + (timerRunningSince === null ? 0 : now - timerRunningSince);
  const timerRunning = timerRunningSince !== null;
  const targetMs = targetMinutes * 60_000;
  const remaining = targetMs - elapsed;
  const timerTone = !targetMs ? "text-ink" : remaining < 0 ? "text-danger" : remaining <= 2 * 60_000 ? "text-rubric" : "text-ink";
  const timerLabel = !targetMs ? formatDuration(elapsed) : remaining < 0 ? `+${formatDuration(remaining)}` : formatDuration(remaining);
  const timerTitle = !targetMs ? "Time preaching" : remaining < 0 ? "Over your target" : "Time left";

  const flash = useCallback((next: Notice) => setNotice(next), []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), notice.action ? 6000 : 2500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  // ---- Timer ---------------------------------------------------------------

  const startTimer = useCallback(() => {
    timerTouchedRef.current = true;
    setTimerRunningSince((since) => since ?? Date.now());
  }, []);

  const pauseTimer = useCallback(() => {
    setTimerRunningSince((since) => {
      if (since !== null) setTimerBanked((banked) => banked + Date.now() - since);
      return null;
    });
  }, []);

  const resetTimer = useCallback(() => {
    timerTouchedRef.current = true;
    setTimerRunningSince(null);
    setTimerBanked(0);
  }, []);

  /** The timer starts by itself the first time you move on, not when Preach opens during the worship set. */
  const autoStartTimer = useCallback(() => {
    if (!timerTouchedRef.current) startTimer();
  }, [startTimer]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // ---- Keeping your place --------------------------------------------------

  const captureAnchor = useCallback(() => {
    const scroller = scrollerRef.current;
    const blocks = blocksRef.current;
    if (scroller && blocks) pendingAnchorRef.current = readAnchor(scroller, blocks);
  }, []);

  const changeSize = useCallback(
    (delta: number) => {
      captureAnchor();
      setSizeIndex((index) => clampIndex(index + delta, SIZES.length));
    },
    [captureAnchor],
  );

  const setChrome = useCallback((visible: boolean) => {
    // Hiding the bar must not move the words you are reading.
    pendingScreenTopRef.current = scrollerRef.current?.getBoundingClientRect().top ?? null;
    setChromeVisible(visible);
    if (!visible) setPanel(null);
  }, []);

  // Text size changed: put the same words back at the top of the screen.
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    const blocks = blocksRef.current;
    const anchor = pendingAnchorRef.current;
    pendingAnchorRef.current = null;
    if (scroller && blocks && anchor) applyAnchor(scroller, blocks, anchor);
    writeValue(SIZE_KEY, String(sizeIndex));
  }, [sizeIndex]);

  // Bar shown or hidden: keep the words where they were on screen.
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    const before = pendingScreenTopRef.current;
    pendingScreenTopRef.current = null;
    if (!scroller || before === null) return;
    scroller.scrollTop += scroller.getBoundingClientRect().top - before;
  }, [chromeVisible]);

  // The note's content changed (a collaborator edited it) or Preach just
  // opened: rebuild the outline, and keep or restore the reading position.
  const restoredRef = useRef(false);
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    const blocks = blocksRef.current;
    if (!scroller || !blocks) return;

    setHeadings(
      (Array.from(blocks.querySelectorAll("h1, h2, h3")) as HTMLElement[])
        .map((element) => ({ element, text: element.textContent?.trim() ?? "", level: Number(element.tagName[1]) }))
        .filter((heading) => heading.text),
    );

    if (restoredRef.current) {
      applyAnchor(scroller, blocks, lastAnchorRef.current);
      return;
    }
    restoredRef.current = true;
    try {
      const saved = JSON.parse(window.localStorage.getItem(POSITION_KEY + noteId) ?? "null") as (Anchor & { at: number }) | null;
      if (saved && Date.now() - saved.at < RESUME_WINDOW_MS && (saved.index > 0 || (saved.index === 0 && saved.ratio > 0.05))) {
        applyAnchor(scroller, blocks, saved);
        lastAnchorRef.current = { index: saved.index, ratio: saved.ratio };
        flash({
          text: "Picked up where you left off",
          action: {
            label: "Back to top",
            run: () => {
              if (scrollerRef.current) scrollerRef.current.scrollTop = 0;
              setNotice(null);
            },
          },
        });
      }
    } catch {
      // No saved position.
    }
  }, [html, noteId, flash]);

  // On scroll: progress line, current section, and the saved position.
  useEffect(() => {
    const scroller = scrollerRef.current;
    const blocks = blocksRef.current;
    if (!scroller || !blocks) return;
    let frame = 0;
    let lastSaved = 0;

    const save = () => {
      writeValue(POSITION_KEY + noteId, JSON.stringify({ ...lastAnchorRef.current, at: Date.now() }));
      lastSaved = Date.now();
    };

    const update = () => {
      frame = 0;
      const max = scroller.scrollHeight - scroller.clientHeight;
      const progress = max > 0 ? Math.min(1, scroller.scrollTop / max) : 0;
      if (progressRef.current) progressRef.current.style.transform = `scaleX(${progress})`;

      const line = scroller.scrollTop + scroller.clientHeight / 3;
      let current = -1;
      headings.forEach((heading, index) => {
        if (contentTop(heading.element, scroller) <= line) current = index;
      });
      setCurrentHeading(current);

      lastAnchorRef.current = readAnchor(scroller, blocks);
      if (Date.now() - lastSaved > 1000) save();
    };

    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    update();
    scroller.addEventListener("scroll", onScroll, { passive: true });
    const onHide = () => document.visibilityState === "hidden" && save();
    document.addEventListener("visibilitychange", onHide);
    return () => {
      scroller.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", onHide);
      if (frame) window.cancelAnimationFrame(frame);
      save();
    };
  }, [headings, noteId]);

  // ---- Moving through the note --------------------------------------------

  const scrollToY = useCallback(
    (top: number) => {
      const scroller = scrollerRef.current;
      if (!scroller) return;
      // While auto-scroll runs it sets the position every frame, which would
      // cancel a smooth scroll halfway; jump instead and let it carry on.
      const behavior: ScrollBehavior = playing || prefersReducedMotion() ? "auto" : "smooth";
      scroller.scrollTo({ top, behavior });
    },
    [playing],
  );

  const page = useCallback(
    (direction: 1 | -1) => {
      const scroller = scrollerRef.current;
      if (!scroller) return;
      autoStartTimer();
      scrollToY(scroller.scrollTop + direction * scroller.clientHeight * PAGE_FRACTION);
    },
    [autoStartTimer, scrollToY],
  );

  const nudge = useCallback(
    (direction: 1 | -1) => {
      const scroller = scrollerRef.current;
      if (scroller) scrollToY(scroller.scrollTop + direction * fontSize * LINE_HEIGHT * 2);
    },
    [fontSize, scrollToY],
  );

  const jumpTo = useCallback(
    (heading: Heading) => {
      const scroller = scrollerRef.current;
      if (!scroller) return;
      autoStartTimer();
      setPanel(null);
      scrollToY(contentTop(heading.element, scroller) - fontSize);
    },
    [autoStartTimer, fontSize, scrollToY],
  );

  // ---- Auto-scroll ---------------------------------------------------------

  const togglePlaying = useCallback(() => {
    setAutoScrollUsed(true);
    setPlaying((value) => {
      if (!value) autoStartTimer();
      return !value;
    });
  }, [autoStartTimer]);

  const changeSpeed = useCallback((delta: number) => {
    setAutoScrollUsed(true);
    setSpeedIndex((index) => {
      const next = clampIndex(index + delta, SPEEDS.length);
      writeValue(SPEED_KEY, String(next));
      return next;
    });
  }, []);

  useEffect(() => {
    if (!playing) return;
    const scroller = scrollerRef.current;
    const article = articleRef.current;
    if (!scroller || !article) return;
    const pixelsPerSecond = (SPEEDS[speedIndex] * fontSize * LINE_HEIGHT) / 60;
    // Reading speed is a fraction of a pixel a frame (about 0.2px at the
    // default), but browsers snap scrollTop to whole pixels. Driving scrollTop
    // alone held the text still for several frames and then jumped a pixel,
    // a dozen times a second: a shudder, not a scroll. So the whole pixels go
    // to scrollTop and the remainder to a transform, which the compositor
    // draws at sub-pixel offsets, and the text glides.
    let position = scroller.scrollTop;
    let written = scroller.scrollTop;
    let last = performance.now();
    let frame = 0;
    article.style.willChange = "transform";

    const step = (time: number) => {
      const seconds = Math.min(0.1, (time - last) / 1000);
      last = time;
      // Something else moved the page (a clicker, the outline): carry on from there.
      if (Math.abs(scroller.scrollTop - written) > 0.5) position = scroller.scrollTop;
      position += seconds * pixelsPerSecond;
      const whole = Math.floor(position);
      if (whole !== Math.floor(written)) scroller.scrollTop = whole;
      // Read back: the browser clamps at the end and may round differently.
      written = scroller.scrollTop;
      article.style.transform = `translate3d(0, ${(written - position).toFixed(3)}px, 0)`;
      if (written >= scroller.scrollHeight - scroller.clientHeight - 1) {
        article.style.transform = "";
        setPlaying(false);
        flash({ text: "End of note" });
        return;
      }
      frame = window.requestAnimationFrame(step);
    };
    frame = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(frame);
      article.style.transform = "";
      article.style.willChange = "";
    };
  }, [playing, speedIndex, fontSize, flash]);

  /** Touching or wheeling the text while it scrolls means "wait". */
  const pauseForUser = useCallback(() => {
    if (!playing) return false;
    setPlaying(false);
    flash({ text: "Auto-scroll paused" });
    return true;
  }, [playing, flash]);

  // ---- Taps on the text ----------------------------------------------------

  const onPointerDown = (event: React.PointerEvent) => {
    const pausedPlayback = pauseForUser();
    pointerRef.current = { x: event.clientX, y: event.clientY, time: Date.now(), pausedPlayback };
  };

  /**
   * On a touch screen the text is the remote: tap the lower part to go on, the
   * upper part to go back, the middle to show or hide the controls. A drag is
   * a scroll, not a tap; a tap that paused auto-scroll does nothing else.
   */
  const onPointerUp = (event: React.PointerEvent) => {
    const start = pointerRef.current;
    pointerRef.current = null;
    if (!start || start.pausedPlayback || event.pointerType === "mouse") return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10 || Date.now() - start.time > 500) return;
    if (isInteractive(event.target)) return;
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const rect = scroller.getBoundingClientRect();
    const fraction = (event.clientY - rect.top) / rect.height;
    if (fraction > 0.6) page(1);
    else if (fraction < 0.25) page(-1);
    else setChrome(!chromeVisible);
  };

  // ---- Keyboard and presentation clickers ---------------------------------

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("select, input, textarea")) return;
      const onButton = Boolean(target?.closest("button"));

      if (blackout) {
        event.preventDefault();
        setBlackout(false);
        return;
      }

      switch (event.key) {
        case "Escape":
          if (panel) setPanel(null);
          else onClose();
          return;
        // Clickers send Page Down/Up or the arrow keys; some send Space/Enter.
        case "PageDown":
        case "ArrowRight":
          event.preventDefault();
          page(1);
          return;
        case "PageUp":
        case "ArrowLeft":
          event.preventDefault();
          page(-1);
          return;
        case " ":
          if (onButton) return;
          event.preventDefault();
          page(event.shiftKey ? -1 : 1);
          return;
        case "ArrowDown":
          event.preventDefault();
          nudge(1);
          return;
        case "ArrowUp":
          event.preventDefault();
          nudge(-1);
          return;
        case "Home":
          event.preventDefault();
          scrollToY(0);
          return;
        case "End":
          event.preventDefault();
          scrollToY(scrollerRef.current?.scrollHeight ?? 0);
          return;
        // A clicker's "blank screen" button sends B or a full stop.
        case "b":
        case "B":
        case ".":
          event.preventDefault();
          setPlaying(false);
          setBlackout(true);
          return;
        case "p":
        case "P":
        case "k":
          event.preventDefault();
          togglePlaying();
          return;
        case "[":
          changeSpeed(-1);
          return;
        case "]":
          changeSpeed(1);
          return;
        case "+":
        case "=":
          changeSize(1);
          return;
        case "-":
          changeSize(-1);
          return;
        case "t":
        case "T":
          if (timerRunning) pauseTimer();
          else startTimer();
          return;
        case "h":
        case "H":
          setChrome(!chromeVisible);
          return;
        case "o":
        case "O":
          setChrome(true);
          setPanel((current) => (current === "outline" ? null : "outline"));
          return;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [blackout, panel, onClose, page, nudge, scrollToY, togglePlaying, changeSpeed, changeSize, timerRunning, pauseTimer, startTimer, setChrome, chromeVisible]);

  // ---- Screen: wake lock, fullscreen, focus, scroll lock -------------------

  useEffect(() => {
    let sentinel: WakeLockSentinelLike | null = null;
    let cancelled = false;
    const nav = navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<WakeLockSentinelLike> } };
    if (!nav.wakeLock) return;

    const acquire = () => {
      nav.wakeLock
        ?.request("screen")
        .then((lock) => {
          if (cancelled) {
            void lock.release();
            return;
          }
          sentinel = lock;
          setWakeLock("on");
          lock.addEventListener?.("release", () => {
            if (!cancelled && document.visibilityState === "visible") setWakeLock("unavailable");
          });
        })
        .catch(() => setWakeLock("unavailable"));
    };

    acquire();
    // The browser drops the lock whenever the tab is hidden; take it back.
    const onVisible = () => document.visibilityState === "visible" && acquire();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      void sentinel?.release();
    };
  }, []);

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === containerRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    };
  }, []);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    else void containerRef.current?.requestFullscreen().catch(() => flash({ text: "This browser won't go full screen" }));
  };

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    containerRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus?.();
    };
  }, []);

  const toggleDark = () => {
    const next = !dark;
    setDark(next);
    writeValue(THEME_KEY, next ? "dark" : "light");
  };

  const chooseTarget = (minutes: number) => {
    setTargetMinutes(minutes);
    writeValue(TARGET_KEY, String(minutes));
  };

  // ---- Render --------------------------------------------------------------

  // Idle and pressed never share colour classes: in one class list Tailwind's
  // source order, not the order written, would decide which colour wins.
  const controlShape = "inline-flex h-9 items-center justify-center rounded-full border px-3 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";
  const control = (isPressed = false) =>
    `${controlShape} ${isPressed ? "border-ink bg-ink text-paper" : "border-line-strong bg-surface text-ink-2 hover:bg-sunken hover:text-ink"}`;
  const sectionLabel = currentHeading >= 0 ? headings[currentHeading]?.text : title || "Untitled Note";
  const speedTitle = `${SPEEDS[speedIndex]} lines a minute`;

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Preach: ${title || "Untitled Note"}`}
      tabIndex={-1}
      className={`fixed inset-0 z-[60] flex flex-col outline-none ${dark ? "theme-dark bg-paper text-ink" : "theme-light bg-surface text-ink"}`}
    >
      {/* How far through the note you are; stays when the bar is hidden. */}
      <div aria-hidden="true" className="absolute inset-x-0 top-0 z-30 h-0.5">
        <div ref={progressRef} className="h-full origin-left bg-rubric" style={{ transform: "scaleX(0)" }} />
      </div>

      {/* Clicking anywhere outside an open panel closes it; the bar sits above this, so its buttons still work in one click. */}
      {panel ? <div className="fixed inset-0 z-10" aria-hidden="true" onClick={() => setPanel(null)} /> : null}

      <div
        className={`relative z-20 flex flex-wrap items-center gap-2 border-b border-line px-3 py-2.5 sm:px-5 ${chromeVisible ? "" : "hidden"}`}
        inert={!chromeVisible}
      >
        <button
          type="button"
          onClick={() => setPanel(panel === "outline" ? null : "outline")}
          aria-expanded={panel === "outline"}
          className={`${control(panel === "outline")} mr-auto min-w-0 max-w-full gap-2 sm:max-w-[40%] `}
          title="Outline (O)"
        >
          <svg viewBox="0 0 16 16" aria-hidden="true" className="h-3.5 w-3.5 shrink-0">
            <path d="M2 4h12M2 8h9M2 12h11" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
          <span className="truncate">{sectionLabel}</span>
        </button>

        <button
          type="button"
          onClick={() => setPanel(panel === "timer" ? null : "timer")}
          aria-expanded={panel === "timer"}
          className={`${control(panel === "timer")} gap-1.5 font-mono tabular-nums `}
          title={`${timerTitle} (T to start or pause)`}
        >
          {timerRunning ? null : <span className="font-sans">{elapsed ? "Paused" : "Timer"}</span>}
          <span className={panel === "timer" ? "" : timerTone}>{timerLabel}</span>
        </button>

        <div className="flex items-center gap-1" role="group" aria-label="Auto-scroll">
          <button
            type="button"
            onClick={togglePlaying}
            className={`${control(playing)} gap-1.5 `}
            aria-pressed={playing}
            title={`Auto-scroll, ${speedTitle} (P)`}
          >
            {playing ? (
              <svg viewBox="0 0 16 16" aria-hidden="true" className="h-3 w-3">
                <path d="M4 3h3v10H4zM9 3h3v10H9z" fill="currentColor" />
              </svg>
            ) : (
              <svg viewBox="0 0 16 16" aria-hidden="true" className="h-3 w-3">
                <path d="M4 2.5l9.5 5.5L4 13.5z" fill="currentColor" />
              </svg>
            )}
            <span>{playing ? "Pause" : "Scroll"}</span>
          </button>
          <button type="button" onClick={() => changeSpeed(-1)} disabled={speedIndex === 0} className={`${control()} w-9 px-0 disabled:opacity-40`} aria-label="Slower" title="Slower ([)">
            −
          </button>
          <span className="hidden w-14 text-center text-xs text-ink-3 sm:inline" title={speedTitle}>
            Speed {speedIndex + 1}
          </span>
          <button type="button" onClick={() => changeSpeed(1)} disabled={speedIndex === SPEEDS.length - 1} className={`${control()} w-9 px-0 disabled:opacity-40`} aria-label="Faster" title="Faster (])">
            +
          </button>
        </div>

        <button
          type="button"
          onClick={() => setPanel(panel === "display" ? null : "display")}
          aria-expanded={panel === "display"}
          className={`${control(panel === "display")}`}
          title="Text size, theme, full screen and shortcuts"
        >
          Aa
        </button>
        <button type="button" onClick={() => setChrome(false)} className={control()} title="Hide the controls (H). Tap the middle of the screen to bring them back.">
          Hide
        </button>
        <button
          type="button"
          onClick={onClose}
          className="ml-1 inline-flex h-9 items-center rounded-full bg-rubric px-4 text-xs font-medium text-on-fill transition hover:bg-rubric-2 sm:ml-3"
        >
          Done
        </button>

        {wakeLock === "unavailable" && !wakeNoteDismissed ? (
          <p className="flex basis-full items-center gap-3 text-xs text-ink-3">
            This browser may let the screen dim. Turn off auto-lock in your device settings before you preach.
            <button type="button" onClick={() => setWakeNoteDismissed(true)} className="shrink-0 font-medium text-ink-2 underline underline-offset-2 hover:text-ink">
              Got it
            </button>
          </p>
        ) : null}

        {panel ? (
          <>
            <div
              className={`absolute top-full z-10 mt-2 max-h-[70vh] w-[min(22rem,calc(100vw-1.5rem))] overflow-y-auto rounded-2xl border border-line bg-surface p-4 text-sm shadow-pop ${
                panel === "outline" ? "left-3 sm:left-5" : "right-3 sm:right-5"
              }`}
            >
              {panel === "outline" ? (
                headings.length ? (
                  <nav aria-label="Outline">
                    <ol className="space-y-0.5">
                      {headings.map((heading, index) => (
                        <li key={index}>
                          <button
                            type="button"
                            onClick={() => jumpTo(heading)}
                            aria-current={index === currentHeading ? "location" : undefined}
                            className={`w-full rounded-xl px-3 py-2 text-left transition hover:bg-sunken ${
                              heading.level === 3 ? "pl-7 text-ink-2" : "font-medium"
                            } ${index === currentHeading ? "bg-rubric-soft text-ink" : ""}`}
                          >
                            {heading.text}
                          </button>
                        </li>
                      ))}
                    </ol>
                  </nav>
                ) : (
                  <p className="text-ink-3">Headings in your note show up here, so you can jump between your points.</p>
                )
              ) : null}

              {panel === "timer" ? (
                <div>
                  <p className={`font-mono text-3xl tabular-nums ${timerTone}`}>{timerLabel}</p>
                  <p className="mt-1 text-xs text-ink-3">
                    {targetMs ? `${formatDuration(elapsed)} of ${targetMinutes} min` : "Time preaching"} · it starts by itself when you first move on.
                  </p>
                  <div className="mt-4 flex gap-2">
                    <button type="button" onClick={timerRunning ? pauseTimer : startTimer} className={`${control(!(timerRunning))}`}>
                      {timerRunning ? "Pause" : elapsed ? "Resume" : "Start"}
                    </button>
                    <button type="button" onClick={resetTimer} disabled={!elapsed && !timerRunning} className={`${control()} disabled:opacity-40`}>
                      Reset
                    </button>
                  </div>
                  <label className="mt-4 flex items-center justify-between gap-3 text-ink-2">
                    Target length
                    <select
                      value={targetMinutes}
                      onChange={(event) => chooseTarget(Number(event.target.value))}
                      className="rounded-xl border border-line-strong bg-surface px-3 py-1.5 text-sm text-ink"
                    >
                      {TARGETS.map((minutes) => (
                        <option key={minutes} value={minutes}>
                          {minutes ? `${minutes} min` : "None"}
                        </option>
                      ))}
                    </select>
                  </label>
                  {targetMs ? <p className="mt-2 text-xs text-ink-3">The clock turns red when you go over, and burgundy for the last two minutes.</p> : null}
                </div>
              ) : null}

              {panel === "display" ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-ink-2">Text size</span>
                    <div className="flex items-center gap-1">
                      <button type="button" onClick={() => changeSize(-1)} disabled={sizeIndex === 0} className={`${control()} w-9 px-0 disabled:opacity-40`} aria-label="Smaller text">
                        A−
                      </button>
                      <button type="button" onClick={() => changeSize(1)} disabled={sizeIndex === SIZES.length - 1} className={`${control()} w-9 px-0 text-sm disabled:opacity-40`} aria-label="Larger text">
                        A+
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-ink-2">Dark background</span>
                    <button type="button" role="switch" aria-checked={dark} onClick={toggleDark} className={`${control(dark)}`}>
                      {dark ? "On" : "Off"}
                    </button>
                  </div>
                  {fullscreenSupported ? (
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-ink-2">Full screen</span>
                      <button type="button" role="switch" aria-checked={fullscreen} onClick={toggleFullscreen} className={`${control(fullscreen)}`}>
                        {fullscreen ? "On" : "Off"}
                      </button>
                    </div>
                  ) : null}
                  <div className="border-t border-line pt-3 text-xs leading-6 text-ink-3">
                    <p className="font-medium text-ink-2">Clicker and keyboard</p>
                    <p>Next / previous screen: Page Down, →, Space / Page Up, ←</p>
                    <p>Blank the screen: B or . · Outline: O · Hide bar: H</p>
                    <p>Auto-scroll: P · slower / faster: [ ] · Timer: T</p>
                    <p className="mt-1">On a touch screen, tap low to go on, high to go back, the middle for the controls.</p>
                  </div>
                </div>
              ) : null}
            </div>
          </>
        ) : null}
      </div>

      <div
        ref={scrollerRef}
        className="min-h-0 flex-1 touch-manipulation overflow-y-auto overscroll-contain"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (pointerRef.current = null)}
        onWheel={() => pauseForUser()}
      >
        {/* About 60 characters a line at every size: short enough to take in at a glance from the pulpit. */}
        <article ref={articleRef} className="mx-auto w-full max-w-[32em] px-5 pb-[45vh] pt-8 sm:px-10" style={{ fontSize }}>
          <h1 className="mb-6 text-[1.6em] font-semibold leading-tight tracking-tight">{title || "Untitled Note"}</h1>
          <div ref={blocksRef} className="scholia-blocks present-blocks" dangerouslySetInnerHTML={{ __html: html }} />
        </article>
      </div>

      {/* Bottom-right: auto-scroll, the timer and the way back to the controls, when the bar is out of the way. */}
      {!chromeVisible || (autoScrollUsed && !playing) ? (
        <div className="pointer-events-none absolute bottom-4 right-4 z-20 flex items-center gap-1.5">
          {!chromeVisible && (timerRunning || elapsed > 0) ? (
            <span className={`pointer-events-auto rounded-full border border-line bg-surface/90 px-3 py-1.5 font-mono text-xs tabular-nums ${timerTone}`} title={timerTitle}>
              {timerLabel}
            </span>
          ) : null}
          {autoScrollUsed ? (
            <button type="button" onClick={togglePlaying} className={`pointer-events-auto ${control(!(playing))}`} aria-pressed={playing}>
              {playing ? "Pause" : "Resume scrolling"}
            </button>
          ) : null}
          {!chromeVisible ? (
            <button type="button" onClick={() => setChrome(true)} className={`pointer-events-auto ${control()}`}>
              Controls
            </button>
          ) : null}
        </div>
      ) : null}

      <div aria-live="polite" className="pointer-events-none absolute inset-x-0 bottom-16 z-30 flex justify-center px-4">
        {notice ? (
          <div className="pointer-events-auto flex items-center gap-3 rounded-full border border-line bg-surface px-4 py-2 text-sm text-ink shadow-pop">
            <span>{notice.text}</span>
            {notice.action ? (
              <button type="button" onClick={notice.action.run} className="font-medium text-rubric underline-offset-4 hover:underline">
                {notice.action.label}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {blackout ? (
        <button
          type="button"
          onClick={() => setBlackout(false)}
          className="absolute inset-0 z-50 cursor-default bg-black"
          aria-label="Screen blanked. Press any key or tap to show the note again."
        />
      ) : null}
    </div>
  );
}
