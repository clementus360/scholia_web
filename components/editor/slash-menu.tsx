"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { SlashItem } from "@/components/editor/extensions";

export type SlashMenuHandle = {
  onKeyDown: (event: KeyboardEvent) => boolean;
};

export type SlashMenuState = {
  items: SlashItem[];
  rect: DOMRect | null;
  command: (item: SlashItem) => void;
};

const MENU_WIDTH = 288;
const MENU_MAX_HEIGHT = 340;

/** The floating list of blocks shown after typing "/". */
export const SlashMenu = forwardRef<SlashMenuHandle, SlashMenuState>(function SlashMenu(
  { items, rect, command },
  ref,
) {
  const [selected, setSelected] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const [previousItems, setPreviousItems] = useState(items);

  // Back to the first item whenever the query changes the list.
  if (previousItems !== items) {
    setPreviousItems(items);
    setSelected(0);
  }

  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${selected}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  useImperativeHandle(ref, () => ({
    onKeyDown: (event) => {
      if (items.length === 0) return false;

      if (event.key === "ArrowDown") {
        setSelected((index) => (index + 1) % items.length);
        return true;
      }

      if (event.key === "ArrowUp") {
        setSelected((index) => (index - 1 + items.length) % items.length);
        return true;
      }

      if (event.key === "Enter" || event.key === "Tab") {
        const item = items[selected];
        if (item) command(item);
        return true;
      }

      return false;
    },
  }));

  if (!rect) return null;

  const below = rect.bottom + 6;
  const fitsBelow = below + Math.min(MENU_MAX_HEIGHT, items.length * 52 + 40) < window.innerHeight;
  const style: React.CSSProperties = {
    position: "fixed",
    left: Math.min(Math.max(rect.left, 12), window.innerWidth - MENU_WIDTH - 12),
    width: MENU_WIDTH,
    maxHeight: MENU_MAX_HEIGHT,
    ...(fitsBelow ? { top: below } : { bottom: window.innerHeight - rect.top + 6 }),
  };

  return createPortal(
    <div
      ref={listRef}
      style={style}
      role="listbox"
      aria-label="Insert block"
      className="z-[70] overflow-y-auto rounded-xl border border-line bg-surface p-1.5 shadow-pop"
      onMouseDown={(event) => event.preventDefault()}
    >
      {items.length === 0 ? (
        <p className="px-3 py-2 text-sm text-ink-3">No matching blocks</p>
      ) : (
        <>
          <p className="px-2.5 pb-1 pt-1.5 text-xs font-semibold text-ink-3">
            Blocks
          </p>
          {items.map((item, index) => (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={index === selected}
              data-index={index}
              onMouseEnter={() => setSelected(index)}
              onClick={() => command(item)}
              className={`flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors ${
                index === selected ? "bg-sunken" : ""
              }`}
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-line bg-surface text-sm font-semibold text-ink-2">
                {item.icon}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-medium text-ink">{item.title}</span>
                <span className="block truncate text-xs text-ink-3">{item.description}</span>
              </span>
            </button>
          ))}
        </>
      )}
    </div>,
    document.body,
  );
});
