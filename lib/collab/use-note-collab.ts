"use client";

import { useEffect, useRef, useState } from "react";
import { NoteCollabProvider } from "@/lib/collab/provider";
import type { CollabPeer, CollabStatus, CollabUser } from "@/lib/collab/provider";
import { buildSeedUpdate } from "@/lib/collab/seed";
import { roleAtLeast } from "@/lib/scholia";
import type { NoteRole } from "@/lib/types";

export type NoteCollabState =
  | { phase: "loading" }
  /** Live document ready for the editor. */
  | { phase: "ready"; provider: NoteCollabProvider }
  /**
   * No collaborative document exists yet and this user cannot create one
   * (they can only view or comment). Show the stored HTML read-only; it turns
   * live once an editor opens the note.
   */
  | { phase: "static" }
  | { phase: "error"; message: string };

type NoteSeedSource = { id: number; role: NoteRole; content: string; title: string };

/**
 * Opens the live document of one note and closes it when the note changes or
 * the component unmounts. The seed source is read once per note: the note's
 * HTML only matters the very first time anyone opens it collaboratively.
 */
export function useNoteCollab(note: NoteSeedSource | null, user: CollabUser | null) {
  // Everything below is tagged with the session it came from, so switching
  // notes shows "loading" straight away instead of the last note's state.
  const [session, setSession] = useState<{
    key: string;
    state: NoteCollabState;
    status: CollabStatus;
    peers: CollabPeer[];
  } | null>(null);
  const [commentsVersion, setCommentsVersion] = useState(0);

  const noteRef = useRef(note);
  useEffect(() => {
    noteRef.current = note;
  });

  const noteId = note?.id ?? null;
  const canWrite = note ? roleAtLeast(note.role, "editor") : false;
  const userName = user?.name ?? null;
  const userColor = user?.color ?? null;
  const key = `${noteId}:${canWrite}:${userName}:${userColor}`;

  useEffect(() => {
    if (noteId === null || !userName || !userColor) return;

    let cancelled = false;
    const update = (patch: Partial<{ state: NoteCollabState; status: CollabStatus; peers: CollabPeer[] }>) => {
      if (cancelled) return;
      setSession((current) => ({
        key,
        state: { phase: "loading" },
        status: "connecting",
        peers: [],
        ...(current?.key === key ? current : {}),
        ...patch,
      }));
    };

    const provider = new NoteCollabProvider({
      noteId,
      canWrite,
      user: { name: userName, color: userColor },
      buildSeed: () => {
        const source = noteRef.current;
        return buildSeedUpdate(source?.content ?? "", source?.title ?? "");
      },
      onStatus: (status) => update({ status }),
      onPeers: (peers) => update({ peers }),
      onCommentsChanged: () => !cancelled && setCommentsVersion((version) => version + 1),
    });

    provider
      .start()
      .then((result) => {
        update({ state: result.kind === "ready" ? { phase: "ready", provider } : { phase: "static" } });
      })
      .catch((error: unknown) => {
        update({
          state: {
            phase: "error",
            message: error instanceof Error ? error.message : "Could not open this note for live editing.",
          },
        });
      });

    return () => {
      cancelled = true;
      provider.destroy();
    };
  }, [key, noteId, canWrite, userName, userColor]);

  const current = session?.key === key ? session : null;
  const state: NoteCollabState = current?.state ?? { phase: "loading" };
  const status: CollabStatus = current?.status ?? "connecting";
  const peers = current?.peers ?? NO_PEERS;

  return { state, status, peers, commentsVersion };
}

const NO_PEERS: CollabPeer[] = [];

const CURSOR_COLORS = ["#b4235a", "#1f7a6d", "#7a4fd1", "#c26a10", "#2563a8", "#3f7d20", "#a8326e", "#5b6b00"];

/** A stable colour per person, so their cursor looks the same everywhere. */
export function collabColorFor(userId: string): string {
  let hash = 0;
  for (let i = 0; i < userId.length; i += 1) {
    hash = (hash * 31 + userId.charCodeAt(i)) | 0;
  }
  return CURSOR_COLORS[Math.abs(hash) % CURSOR_COLORS.length];
}
