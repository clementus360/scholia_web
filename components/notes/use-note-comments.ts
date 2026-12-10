"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  createComment,
  deleteComment,
  fetchComments,
  updateComment,
} from "@/lib/scholia";
import type { NoteComment } from "@/lib/types";

/** How often comments are refetched while a note is open. Editors' changes
 *  arrive sooner, over the live channel; commenters' only this way. */
const POLL_MS = 20_000;

/**
 * The comments of one note, kept fresh while it is open.
 *
 * `version` bumps when the live channel says someone changed a comment.
 * `notify` tells everyone else after a change made here.
 */
export function useNoteComments(noteId: number | null, version: number, notify: () => void) {
  // Tagged with the note it belongs to, so a switch never shows the previous
  // note's comments, even for the moment before the new ones arrive.
  const [loaded, setLoaded] = useState<{ noteId: number; comments: NoteComment[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);
  const notifyRef = useRef(notify);

  useEffect(() => {
    notifyRef.current = notify;
  }, [notify]);

  useEffect(() => {
    if (noteId === null) return;

    let active = true;
    const load = () =>
      fetchComments(noteId)
        .then((comments) => {
          if (!active) return;
          setLoaded({ noteId, comments });
          setError(null);
        })
        .catch((err: unknown) => {
          if (active) setError(err instanceof Error ? err.message : "Could not load comments.");
        });

    void load();

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, POLL_MS);
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);

    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [noteId, version, refreshToken]);

  const mutate = useCallback(async (run: () => Promise<unknown>) => {
    setError(null);
    try {
      await run();
    } catch (err) {
      setError(err instanceof Error ? err.message : "That did not work. Try again.");
      throw err;
    }
    setRefreshToken((token) => token + 1);
    notifyRef.current();
  }, []);

  const actions = useMemo(
    () => ({
      startThread: (blockId: string, quote: string, body: string) =>
        mutate(() => createComment(noteId!, { blockId, quote, body })),
      reply: (parentId: number, body: string) => mutate(() => createComment(noteId!, { parentId, body })),
      edit: (commentId: number, body: string) => mutate(() => updateComment(noteId!, commentId, { body })),
      setResolved: (commentId: number, resolved: boolean) =>
        mutate(() => updateComment(noteId!, commentId, { resolved })),
      remove: (commentId: number) => mutate(() => deleteComment(noteId!, commentId)),
    }),
    [mutate, noteId],
  );

  const current = loaded && loaded.noteId === noteId ? loaded : null;

  return {
    comments: current?.comments ?? EMPTY,
    error: noteId !== null ? error : null,
    loading: noteId !== null && !current && !error,
    ...actions,
  };
}

const EMPTY: NoteComment[] = [];
