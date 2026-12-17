"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Slide = {
  label: string;
  title: string;
  description: string;
  art: React.ReactNode;
};

const SLIDES: Slide[] = [
  {
    label: "Write",
    title: "Scripture right beside your words",
    description:
      "Type a reference like Romans 8:28 and insert the verse as a quote, in the translation you preach from.",
    art: <NoteArt />,
  },
  {
    label: "Study",
    title: "The original words, without the learning curve",
    description:
      "Every verse opens with its Hebrew or Greek, what each word means, and the people, places and history around it.",
    art: <LexiconArt />,
  },
  {
    label: "Prepare",
    title: "Start from a shape that works",
    description:
      "Templates for manuscripts, outlines, inductive studies and small groups. Folders for every series, search across years of notes.",
    art: <TemplatesArt />,
  },
  {
    label: "Together",
    title: "Write with your team or small group",
    description: "Share a note to write together in real time, and comment on any paragraph.",
    art: <TogetherArt />,
  },
  {
    label: "Share",
    title: "Preach it, print it, publish it",
    description:
      "Large-type Preach mode for the pulpit. Export to Word or PDF. Publish a page anyone can read and send it on WhatsApp.",
    art: <ShareArt />,
  },
];

const INTERVAL_MS = 7000;

/**
 * The half of every auth screen that is not a form: a short tour of what
 * Scholia does, so signing up is also learning the app.
 */
export function OnboardingCarousel({ compact = false }: { compact?: boolean }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const reducedMotion = useRef(false);

  useEffect(() => {
    reducedMotion.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }, []);

  const go = useCallback((next: number) => setIndex((next + SLIDES.length) % SLIDES.length), []);

  useEffect(() => {
    if (paused || reducedMotion.current) return;
    const timer = window.setTimeout(() => go(index + 1), INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [go, index, paused]);

  const current = SLIDES[index];

  return (
    <section
      aria-roledescription="carousel"
      aria-label="What Scholia does"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={`relative flex h-full w-full flex-col overflow-hidden bg-sunken text-ink ${
        compact ? "rounded-3xl p-5" : "rounded-4xl p-8 xl:p-12"
      }`}
    >
      {/* Progress: one segment per slide, the current one filled in. */}
      <div className="flex items-center gap-1.5">
        {SLIDES.map((slide, slideIndex) => (
          <button
            key={slide.label}
            type="button"
            onClick={() => go(slideIndex)}
            aria-label={`Show slide ${slideIndex + 1}: ${slide.label}`}
            aria-current={slideIndex === index}
            className="group flex-1 py-2"
          >
            <span
              className={`block h-[3px] rounded-full transition-colors ${
                slideIndex === index ? "bg-ink" : "bg-line-strong group-hover:bg-ink-3"
              }`}
            />
          </button>
        ))}
      </div>

      <div className="relative mt-4 min-h-0 flex-1">
        {SLIDES.map((slide, slideIndex) => (
          <div
            key={slide.label}
            role="group"
            aria-roledescription="slide"
            aria-label={`${slideIndex + 1} of ${SLIDES.length}: ${slide.title}`}
            aria-hidden={slideIndex !== index}
            className={`absolute inset-0 flex flex-col transition-opacity duration-500 ease-out motion-reduce:transition-none ${
              slideIndex === index ? "opacity-100" : "pointer-events-none opacity-0"
            }`}
          >
            {!compact ? <div className="flex min-h-0 flex-1 items-center justify-center py-6">{slide.art}</div> : null}
            <div className={compact ? "" : "mt-auto"}>
              <p className="text-sm text-ink-3">
                <span className="font-mono text-xs">0{slideIndex + 1}</span>
                <span className="mx-2 text-line-strong">/</span>
                {slide.label}
              </p>
              <h2
                className={`mt-2 font-semibold leading-[1.1] tracking-[-0.03em] text-balance ${
                  compact ? "text-xl" : "text-3xl xl:text-[2.5rem]"
                }`}
              >
                {slide.title}
              </h2>
              <p className={`mt-3 max-w-lg text-ink-2 ${compact ? "text-sm leading-6" : "text-base leading-7"}`}>
                {slide.description}
              </p>
            </div>
          </div>
        ))}
        {/* Holds the height for the absolutely positioned slides. */}
        <div aria-hidden="true" className={`invisible ${compact ? "min-h-40" : "min-h-[30rem]"}`} />
      </div>

      <div className="mt-6 flex items-center justify-between">
        <p className="text-sm text-ink-3" aria-live="polite">
          {index + 1} of {SLIDES.length}
          <span className="sr-only">: {current.title}</span>
        </p>
        <div className="flex gap-2">
          <ArrowButton label="Previous slide" onClick={() => go(index - 1)} direction="left" />
          <ArrowButton label="Next slide" onClick={() => go(index + 1)} direction="right" />
        </div>
      </div>
    </section>
  );
}

function ArrowButton({ label, onClick, direction }: { label: string; onClick: () => void; direction: "left" | "right" }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="flex h-9 w-9 items-center justify-center rounded-full border border-line-strong bg-surface text-ink transition hover:border-ink"
    >
      <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" aria-hidden="true">
        <path
          d={direction === "left" ? "M10 3 5 8l5 5" : "M6 3l5 5-5 5"}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/* Illustrations: small, honest mock-ups of the real interface                */
/* -------------------------------------------------------------------------- */

function Sheet({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`w-full max-w-md rounded-2xl border border-line bg-surface p-5 ${className}`}>{children}</div>;
}

/** A handwritten note in the margin, with a pen stroke pointing at its subject. */
function MarginNote({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <p className={`font-hand text-xl leading-6 text-ink-2 ${className}`}>{children}</p>;
}

function NoteArt() {
  return (
    <div className="relative w-full max-w-md">
      <Sheet>
        <p className="text-xs text-ink-3">Romans · Week 4</p>
        <p className="mt-1 text-lg font-semibold tracking-tight">All things for good</p>
        <p className="mt-3 text-sm leading-6 text-ink-2">
          Paul does not promise that all things <em>are</em> good. Read <span className="hl">Romans 8:28</span> slowly:
        </p>
        <div className="mt-3 rounded-r-xl border-l-2 border-rubric bg-rubric-soft px-3.5 py-2.5">
          <p className="text-xs font-semibold text-rubric">Romans 8:28</p>
          <p className="mt-1 font-serif text-[15px] leading-6">
            And we know that God works all things together for the good of those who love Him, who are called
            according to His purpose.
          </p>
        </div>
      </Sheet>
      <MarginNote className="absolute -right-2 -top-9 rotate-[-4deg]">type it, quote it</MarginNote>
    </div>
  );
}

function LexiconArt() {
  return (
    <div className="relative w-full max-w-md">
      <Sheet>
        <p className="font-serif text-lg leading-8">
          For God so <span className="hl">loved</span> the world…
        </p>
        <div className="mt-4 rounded-xl bg-paper p-4">
          <div className="flex items-baseline gap-2">
            <span className="font-serif text-3xl">ἠγάπησεν</span>
            <span className="text-xs text-ink-3">ēgapēsen · G25</span>
          </div>
          <p className="mt-1 text-xs text-ink-3">Verb · aorist active indicative · 3rd singular</p>
          <p className="mt-2 text-sm">to love, to value, to delight in</p>
        </div>
        <div className="mt-3 flex gap-1.5 text-xs">
          {["Word study", "People", "Places", "History"].map((tab, tabIndex) => (
            <span
              key={tab}
              className={`rounded-full px-2.5 py-1 ${tabIndex === 0 ? "bg-ink text-paper" : "border border-line text-ink-2"}`}
            >
              {tab}
            </span>
          ))}
        </div>
      </Sheet>
    </div>
  );
}

function TemplatesArt() {
  const rows = [
    ["Sermon manuscript", "Text, big idea, movements"],
    ["Sermon outline", "One page to preach from"],
    ["Inductive study", "Observe, interpret, apply"],
    ["Small-group guide", "Read, discuss, pray"],
  ];
  return (
    <Sheet className="p-2">
      {rows.map(([title, hint], rowIndex) => (
        <div
          key={title}
          className={`flex items-center justify-between gap-3 rounded-xl px-3.5 py-3 ${rowIndex === 0 ? "bg-rubric-soft" : ""} ${
            rowIndex > 0 ? "border-t border-line" : ""
          }`}
        >
          <span>
            <span className="block text-sm font-semibold">{title}</span>
            <span className="block text-xs text-ink-3">{hint}</span>
          </span>
          <span className="font-mono text-xs text-ink-3">0{rowIndex + 1}</span>
        </div>
      ))}
    </Sheet>
  );
}

function TogetherArt() {
  return (
    <div className="relative w-full max-w-md">
      <Sheet>
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold">Thursday group · John 15</p>
          <div className="flex -space-x-1.5">
            {["A", "G", "M"].map((letter, letterIndex) => (
              <span
                key={letter}
                className={`flex h-7 w-7 items-center justify-center rounded-full border-2 border-surface text-xs font-semibold ${
                  letterIndex === 0 ? "bg-ink text-paper" : letterIndex === 1 ? "bg-rubric text-paper" : "bg-sunken text-ink"
                }`}
              >
                {letter}
              </span>
            ))}
          </div>
        </div>
        <p className="mt-3 text-sm leading-6 text-ink-2">
          What does it look like to <span className="hl">remain</span> in Him this week?
          <span className="ml-0.5 inline-block h-4 w-0.5 translate-y-0.5 bg-ink" />
        </p>
        <div className="mt-3 border-t border-line pt-3 text-sm leading-6 text-ink-2">
          <span className="font-semibold text-ink">Grace</span> · Could we read verses 1–8 aloud before discussing?
        </div>
      </Sheet>
    </div>
  );
}

function ShareArt() {
  return (
    <div className="w-full max-w-md space-y-3">
      <div className="theme-dark rounded-2xl bg-paper p-5 text-ink">
        <div className="flex items-center justify-between text-xs text-ink-3">
          <span>Preach mode</span>
          <span className="font-mono">12:40</span>
        </div>
        <p className="mt-3 text-2xl font-semibold leading-tight tracking-tight">2. He prunes so we bear more fruit</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {["Word", "PDF", "Markdown", "Public page", "WhatsApp"].map((item) => (
          <span key={item} className="rounded-full border border-line-strong bg-surface px-3.5 py-1.5 text-sm">
            {item}
          </span>
        ))}
      </div>
    </div>
  );
}
