"use client";

import { useState } from "react";
import {
  downloadBlob,
  downloadText,
  fileNameFor,
  printNote,
  toDocx,
  toMarkdown,
  toPlainText,
  type ExportableNote,
} from "@/lib/export";

type Action = "print" | "docx" | "markdown" | "copy" | "whatsapp";

/** Every way out of a note, in one menu. */
export function ExportMenu({
  note,
  publicUrl,
  className = "",
}: {
  note: ExportableNote;
  /** The note's public page, when it is published; shared links point to it. */
  publicUrl?: string | null;
  className?: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [busy, setBusy] = useState<Action | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const flash = (message: string) => {
    setStatus(message);
    window.setTimeout(() => setStatus(null), 2500);
  };

  const run = async (action: Action) => {
    setBusy(action);
    try {
      switch (action) {
        case "print":
          printNote(note, "Written with Scholia");
          break;
        case "docx":
          downloadBlob(await toDocx(note), fileNameFor(note.title, "docx"));
          break;
        case "markdown":
          downloadText(toMarkdown(note), fileNameFor(note.title, "md"), "text/markdown");
          break;
        case "copy":
          await navigator.clipboard.writeText(toPlainText(note, publicUrl ?? undefined));
          flash("Copied - paste it into WhatsApp, an email or a message.");
          break;
        case "whatsapp": {
          // A full study rarely fits a message comfortably, so a published
          // note sends its link and a teaser; otherwise the whole text.
          const text = publicUrl
            ? `*${note.title}*\n${publicUrl}`
            : toPlainText(note);
          window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
          break;
        }
      }
      if (action !== "copy") setIsOpen(false);
    } catch (error) {
      flash(error instanceof Error ? error.message : "That export failed.");
    } finally {
      setBusy(null);
    }
  };

  const items: Array<{ action: Action; label: string; hint: string }> = [
    { action: "print", label: "Print or save as PDF", hint: "Clean pages, quotes styled" },
    { action: "docx", label: "Word document", hint: ".docx for Word or Google Docs" },
    { action: "markdown", label: "Markdown", hint: ".md for Obsidian, Notion, GitHub" },
    { action: "copy", label: "Copy as text", hint: "Formatted for WhatsApp and email" },
    {
      action: "whatsapp",
      label: "Send on WhatsApp",
      hint: publicUrl ? "Shares the public link" : "Sends the full text",
    },
  ];

  return (
    <div className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-ink-3 transition hover:bg-sunken"
      >
        <ExportIcon />
        Export
      </button>

      {isOpen ? (
        <>
          <div className="fixed inset-0 z-30" aria-hidden="true" onClick={() => setIsOpen(false)} />
          <div
            role="menu"
            className="absolute right-0 top-9 z-40 w-72 rounded-2xl border border-line bg-surface p-1.5 shadow-pop"
          >
            {items.map((item) => (
              <button
                key={item.action}
                type="button"
                role="menuitem"
                disabled={busy !== null}
                onClick={() => void run(item.action)}
                className="flex w-full flex-col rounded-xl px-3 py-2 text-left transition hover:bg-paper disabled:opacity-60"
              >
                <span className="text-sm font-medium text-ink">
                  {busy === item.action ? "Working..." : item.label}
                </span>
                <span className="text-xs text-ink-3">{item.hint}</span>
              </button>
            ))}
            {status ? (
              <p role="status" className="mx-2 mb-1 mt-1 rounded-lg bg-ok-soft px-2.5 py-1.5 text-xs text-ok">
                {status}
              </p>
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  );
}

function ExportIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-3.5 w-3.5">
      <path strokeLinecap="round" strokeLinejoin="round" d="M8 2.5v7.5M5 7l3 3 3-3M3 11.5v1A1.5 1.5 0 0 0 4.5 14h7a1.5 1.5 0 0 0 1.5-1.5v-1" />
    </svg>
  );
}
