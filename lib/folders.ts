"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

/**
 * A folder is a name notes carry, so the server only knows folders that hold a
 * note. A folder made before anything is moved into it is remembered here, in
 * this browser, until it has notes of its own.
 */

export const MAX_FOLDER_LENGTH = 80;

export function normalizeFolderName(value: string): string {
  return value.trim().replace(/\s+/g, " ").slice(0, MAX_FOLDER_LENGTH);
}

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = () => listener();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function read(key: string): string {
  try {
    return window.localStorage.getItem(key) ?? "[]";
  } catch {
    return "[]";
  }
}

function parse(raw: string): string[] {
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item !== "") : [];
  } catch {
    return [];
  }
}

/** Folders created in this browser that may not hold a note yet. */
export function useStoredFolders(owner: string | null): [string[], (next: string[]) => void] {
  const key = `scholia:folders:${owner ?? "anonymous"}`;
  const raw = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => "[]",
  );
  const folders = useMemo(() => parse(raw), [raw]);
  const save = useCallback(
    (next: string[]) => {
      try {
        window.localStorage.setItem(key, JSON.stringify(Array.from(new Set(next))));
      } catch {
        // Private mode or a full quota: the folder still works until reload.
      }
      for (const listener of listeners) listener();
    },
    [key],
  );
  return [folders, save];
}
