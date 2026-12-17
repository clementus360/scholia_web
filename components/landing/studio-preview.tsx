"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { NotesSidebar, SidebarToggleIcon } from "@/components/notes/notes-sidebar";
import { FolderPicker } from "@/components/notes/folder-picker";
import { NoteOrganizer } from "@/components/notes/note-organizer";
import { InteractiveVerseLines } from "@/components/context/verse-word-text";
import { LexiconTab, lexiconEntryElementId } from "@/components/context/lexicon-tab";
import { normalizeVerseContext } from "@/lib/context-normalize";
import type { LocalNote } from "@/lib/types";
import demoContext from "./studio-demo-data.json";

/**
 * The studio on the landing page, built from the app's own components with
 * demo notes rather than drawn as an illustration, so it cannot drift from
 * what people get. It is laid out at a real desktop size and scaled to fit,
 * like a screenshot; on phones it shows the phone layout instead.
 *
 * Only the verse is live: hovering or tapping a word opens its Greek, as in
 * the app. Everything else is inert.
 */

const DESKTOP_WIDTH = 1280;
const DESKTOP_HEIGHT = 820;
const PHONE_WIDTH = 390;
const PHONE_HEIGHT = 720;
/** Below this container width the phone layout reads better than a tiny desktop. */
const PHONE_BREAKPOINT = 640;

// Noon UTC, so the date reads the same in every time zone.
const at = (day: number) => `2026-11-${String(day).padStart(2, "0")}T12:00:00Z`;

const ACTIVE_ID = 1;

const NOTE_HTML = `
<p>Jesus does not say <em>try harder</em>. In <mark data-color="#f6d5dd" style="background-color: #f6d5dd">John 15:5</mark> the fruit comes from staying connected to the vine.</p>
<blockquote class="verse-quote" data-label="John 15:5" data-verse-id="JHN.15.5"><span class="verse-quote-reference">John 15:5</span><span class="verse-quote-text">I am the vine and you are the branches. The one who remains in Me, and I in him, will bear much fruit. For apart from Me you can do nothing.</span></blockquote>
<h3>1. What “remain” means</h3>
<p>The word is μένω (<em>menō</em>): to stay, to dwell, to keep living somewhere. It is not a visit. Branches do not commute to the vine.</p>
<div data-callout="application" class="callout callout-application"><span class="callout-icon" aria-hidden="true">→</span><div class="callout-body"><p>This week: ten minutes in John 15 each morning, before the phone.</p></div></div>
<h3>2. Pruning is not punishment</h3>
<p>The fruitful branch is the one that gets cut back (<mark data-color="#f6d5dd" style="background-color: #f6d5dd">John 15:2</mark>). Compare <mark data-color="#f6d5dd" style="background-color: #f6d5dd">Hebrews 12:11</mark>: painful at the time, a harvest later.</p>
`;

function demoNote(note: Partial<LocalNote> & Pick<LocalNote, "id" | "title" | "excerpt">): LocalNote {
  return {
    role: "owner",
    ownerName: "",
    createdAt: at(1),
    updatedAt: at(1),
    content: "",
    verseIds: [],
    folder: "",
    tags: [],
    published: false,
    ...note,
  };
}

const NOTES: LocalNote[] = [
  demoNote({
    id: ACTIVE_ID,
    title: "Remain in Me",
    excerpt: "Jesus does not say try harder. In John 15:5 the fruit comes from staying connected to the vine.",
    folder: "Sermons · John",
    tags: ["abiding", "fruit"],
    verseIds: ["JHN.15.5", "JHN.15.2", "HEB.12.11"],
    updatedAt: at(28),
    published: true,
  }),
  demoNote({
    id: 2,
    title: "The Good Shepherd",
    excerpt: "Five times in ten verses: “I am the good shepherd.” Who are the hired hands today?",
    folder: "Sermons · John",
    tags: ["shepherd"],
    verseIds: ["JHN.10.11"],
    updatedAt: at(21),
  }),
  demoNote({
    id: 3,
    title: "Bread of Life",
    excerpt: "The crowd wanted another meal; Jesus offered himself. Start with the feeding of the five thousand.",
    folder: "Sermons · John",
    verseIds: ["JHN.6.35"],
    updatedAt: at(14),
  }),
  demoNote({
    id: 4,
    title: "Week 3 · Abiding questions",
    excerpt: "Read John 15:1-8 aloud twice. What does Jesus promise? What does he ask?",
    folder: "Small group",
    tags: ["abiding"],
    verseIds: ["JHN.15.1"],
    updatedAt: at(26),
  }),
  demoNote({
    id: 5,
    title: "Prayer list",
    excerpt: "The Okafors' move, Ruth's surgery on Thursday, the youth retreat.",
    folder: "Small group",
    tags: ["prayer"],
    updatedAt: at(25),
  }),
  demoNote({
    id: 6,
    title: "Romans 8 outline",
    excerpt: "No condemnation, then no separation: the chapter opens and closes on the same promise.",
    role: "editor",
    ownerName: "Daniel K.",
    verseIds: ["ROM.8.1"],
    updatedAt: at(19),
  }),
  demoNote({
    id: 7,
    title: "Ideas for Advent",
    excerpt: "Isaiah 9, Luke 1, John 1: light coming into darkness.",
    verseIds: ["ISA.9.2"],
    updatedAt: at(10),
  }),
];

const FOLDERS = ["Small group", "Sermons · John"];

const noop = () => {};

export function StudioPreview() {
  const frameRef = useRef<HTMLDivElement>(null);
  const [frameWidth, setFrameWidth] = useState<number | null>(null);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const observer = new ResizeObserver(([entry]) => setFrameWidth(entry.contentRect.width));
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  const phone = frameWidth !== null && frameWidth < PHONE_BREAKPOINT;
  const width = phone ? PHONE_WIDTH : DESKTOP_WIDTH;
  const height = phone ? PHONE_HEIGHT : DESKTOP_HEIGHT;
  // Before the first measurement, assume the frame is as wide as the page
  // allows, so the server render and the first paint keep their place.
  const scale = Math.min(1, (frameWidth ?? DESKTOP_WIDTH) / width);

  return (
    <div
      ref={frameRef}
      role="group"
      aria-label="The Scholia studio, with demo notes"
      className="relative overflow-hidden rounded-3xl border border-line bg-surface text-left"
      style={{ height: height * scale }}
    >
      <div
        className="absolute left-0 top-0 origin-top-left"
        style={{ width, height, transform: `scale(${scale})` }}
      >
        {phone ? <PhoneLayout /> : <DesktopLayout />}
      </div>
    </div>
  );
}

function DesktopLayout() {
  return (
    <div className="flex h-full w-full overflow-hidden bg-surface">
      <div inert className="h-full w-72 shrink-0 border-r border-line">
        <NotesSidebar
          notes={NOTES}
          folders={FOLDERS}
          activeNoteId={ACTIVE_ID}
          selectedVerseId="JHN.15.5"
          onSelectNote={noop}
          onSelectPassage={noop}
          onCreateNote={noop}
          onCreateFolder={noop}
          onRenameFolder={noop}
          onRemoveFolder={noop}
          onMoveNote={noop}
          onToggleSidebar={noop}
          isOpen
          isCreatingNote={false}
          email="you@yourchurch.org"
          onSignOut={noop}
        />
      </div>

      <section className="flex min-w-0 flex-1 flex-col bg-paper px-7 py-6">
        <NoteHeader />
        <NoteBody />
      </section>

      <div className="h-full w-[22rem] shrink-0">
        <StudyRail />
      </div>
    </div>
  );
}

function PhoneLayout() {
  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-paper px-4 pb-4 pt-3">
      <div inert className="-mx-4 mb-3 flex items-center gap-2 border-b border-line px-3 pb-2.5">
        <span className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-xs font-medium text-ink-2">
          <SidebarToggleIcon side="left" isOpen={false} />
          Notes
        </span>
        <span className="mx-auto truncate text-xs font-medium text-ink-3">Scholia</span>
        <span className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-xs font-medium text-ink-2">
          Study
          <SidebarToggleIcon side="right" isOpen={false} />
        </span>
      </div>
      <NoteHeader compact />
      <NoteBody compact />
    </div>
  );
}

function NoteHeader({ compact = false }: { compact?: boolean }) {
  const active = NOTES[0];
  return (
    <div inert className="pb-5">
      <FolderPicker folder={active.folder} folders={FOLDERS} onMove={noop} />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <p className={`min-w-[10rem] flex-1 font-semibold tracking-tight text-ink ${compact ? "text-xl" : "text-2xl"}`}>
          {active.title}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {compact ? null : <Pill>Saved Nov 28</Pill>}
          <span className="rounded-full bg-ok-soft px-3 py-1 text-xs font-medium text-ok">Public</span>
          <Pill>Preach</Pill>
          <Pill>Export</Pill>
          {compact ? null : <Pill>Comments (2)</Pill>}
          <span className="rounded-full bg-rubric px-3.5 py-1 text-xs font-medium text-on-fill">Share</span>
        </div>
      </div>
      <NoteOrganizer tags={active.tags} tagSuggestions={[]} editable onChange={noop} />
    </div>
  );
}

function Pill({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-ink-3">{children}</span>
  );
}

function NoteBody({ compact = false }: { compact?: boolean }) {
  return (
    <div inert className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl border border-line bg-surface">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line px-5 py-3 text-xs text-ink-3">
        <span>
          <kbd className="rounded border border-line-strong bg-sunken px-1 font-sans text-[11px]">/</kbd> for blocks
        </span>
        {compact ? null : <span>Select text to highlight or comment</span>}
        {compact ? null : <span>References like John 3:16 open in the study panel</span>}
      </div>
      <div className="min-h-0 flex-1 overflow-hidden">
        <div className={`note-column mx-auto w-full ${compact ? "px-5 py-5" : "px-12 py-8"}`}>
          {/* A constant written above, not user content. */}
          <div className="scholia-blocks" dangerouslySetInnerHTML={{ __html: NOTE_HTML }} />
        </div>
      </div>
    </div>
  );
}

function StudyRail() {
  const railRef = useRef<HTMLDivElement>(null);
  const context = useMemo(() => normalizeVerseContext(demoContext, "JHN.15.5"), []);

  // "Full entry in Lexicon" scrolls the panel, never the page.
  const openEntry = (strongsId: string) => {
    const rail = railRef.current;
    const entry = document.getElementById(lexiconEntryElementId(strongsId));
    if (!rail || !entry) return;
    const offset = entry.getBoundingClientRect().top - rail.getBoundingClientRect().top;
    rail.scrollTo({ top: rail.scrollTop + offset - 12, behavior: "smooth" });
  };

  return (
    <aside className="h-full w-full border-l border-line bg-surface">
      <div ref={railRef} className="flex h-full min-h-0 flex-col overflow-y-auto px-4 py-5">
        <div inert className="mb-4 flex items-center justify-between gap-2">
          <span className="rounded-full border border-line bg-surface px-2.5 py-1 text-xs font-medium text-ink">
            BSB · Berean Standard Bible
          </span>
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-line bg-surface text-ink-3">
            <SidebarToggleIcon side="right" isOpen />
          </span>
        </div>

        <div className="rounded-3xl border border-line bg-paper p-4">
          <div inert className="flex items-center justify-between gap-2">
            <p className="text-sm text-ink">Scripture</p>
            <span className="rounded-full border border-line bg-surface px-2.5 py-1 text-xs font-medium text-ink-3">
              Read chapter
            </span>
          </div>
          <p className="mt-3 text-3xl font-semibold tracking-tight text-ink">John 15:5</p>
          <div className="mt-4 rounded-xl bg-rubric-soft px-4 py-4 text-[1.125rem] leading-8 text-ink">
            <InteractiveVerseLines
              verses={context.verses}
              analysis={context.analysis}
              lexicon={context.lexicon}
              lexiconDetails={{}}
              onOpenEntry={openEntry}
            />
          </div>
          <div inert>
            <div className="mt-4 flex items-center gap-2 rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-ink-2">
              <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-3.5 w-3.5 -rotate-90 text-ink-3">
                <path strokeLinecap="round" strokeLinejoin="round" d="m4 6 4 4 4-4" />
              </svg>
              <span className="font-medium text-ink">Linked verses</span>
              <span className="ml-auto rounded-full bg-sunken px-2 py-0.5 text-[11px] font-medium text-ink-3">3</span>
            </div>
            <span className="mt-3 flex w-full items-center justify-center rounded-full bg-rubric px-4 py-2.5 text-sm font-medium text-on-fill">
              Insert quote
            </span>
          </div>
        </div>

        <div inert className="mt-6">
          <p className="text-sm font-semibold text-ink">Context</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {[
              ["Lexicon", "Word meaning"],
              ["Geography", "Places and maps"],
              ["History", "Date, setting and background"],
              ["People", "Key persons"],
            ].map(([label, description], index) => (
              <span
                key={label}
                className={`rounded-md border px-3 py-2 ${
                  index === 0 ? "border-transparent bg-ink text-paper" : "border-line bg-surface text-ink-2"
                }`}
              >
                <span className="block text-sm font-semibold leading-tight">{label}</span>
                <span className={`mt-0.5 block text-[11px] leading-tight ${index === 0 ? "text-paper/85" : "text-ink-3"}`}>
                  {description}
                </span>
              </span>
            ))}
          </div>
          <div className="mt-4">
            <LexiconTab
              entries={context.lexicon}
              analysis={context.analysis}
              verses={context.verses}
              lexiconDetails={{}}
            />
          </div>
        </div>
      </div>
    </aside>
  );
}
