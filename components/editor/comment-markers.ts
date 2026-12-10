import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { BLOCK_ID_ATTRIBUTE } from "@/components/editor/schema";

export type CommentMarkerState = {
  /** Open thread count per block id. */
  counts: ReadonlyMap<string, number>;
  activeBlockId: string | null;
};

type CommentMarkerOptions = {
  getState: () => CommentMarkerState;
  onOpen: (blockId: string) => void;
};

export const commentMarkersKey = new PluginKey("commentMarkers");

/**
 * Marks top-level blocks that have open comment threads: a tinted gutter on
 * the block and a count bubble in the right margin that opens its threads.
 *
 * The comment data lives in React. The editor reads it through getState, and
 * the editor component dispatches a transaction with this plugin's key as
 * meta whenever it changes, so the decorations are rebuilt.
 */
export const CommentMarkers = Extension.create<CommentMarkerOptions>({
  name: "commentMarkers",

  addOptions() {
    return {
      getState: () => ({ counts: new Map(), activeBlockId: null }),
      onOpen: () => undefined,
    };
  },

  addProseMirrorPlugins() {
    const build = (doc: ProseMirrorNode) => buildDecorations(doc, this.options.getState(), this.options.onOpen);

    return [
      new Plugin({
        key: commentMarkersKey,
        state: {
          init: (_, state) => build(state.doc),
          apply: (tr, previous, _oldState, newState) => {
            if (tr.docChanged || tr.getMeta(commentMarkersKey)) return build(newState.doc);
            return previous;
          },
        },
        props: {
          decorations(state) {
            return commentMarkersKey.getState(state) as DecorationSet;
          },
        },
      }),
    ];
  },
});

function buildDecorations(
  doc: ProseMirrorNode,
  { counts, activeBlockId }: CommentMarkerState,
  onOpen: (blockId: string) => void,
): DecorationSet {
  if (counts.size === 0 && !activeBlockId) return DecorationSet.empty;

  const decorations: Decoration[] = [];

  doc.forEach((node, offset) => {
    const id = node.attrs[BLOCK_ID_ATTRIBUTE] as string | null | undefined;
    if (!id) return;

    const count = counts.get(id) ?? 0;
    const active = id === activeBlockId;
    if (count === 0 && !active) return;

    decorations.push(
      Decoration.node(offset, offset + node.nodeSize, {
        class: `has-comments${active ? " comment-active" : ""}`,
      }),
    );

    if (count > 0) {
      decorations.push(
        Decoration.widget(offset, () => commentBubble(id, count, onOpen), {
          side: -1,
          key: `comment-${id}-${count}`,
          ignoreSelection: true,
        }),
      );
    }
  });

  return DecorationSet.create(doc, decorations);
}

function commentBubble(blockId: string, count: number, onOpen: (blockId: string) => void): HTMLElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "comment-bubble";
  button.contentEditable = "false";
  button.setAttribute("aria-label", `${count} comment thread${count === 1 ? "" : "s"} on this block`);
  button.textContent = String(count);
  button.addEventListener("mousedown", (event) => event.preventDefault());
  button.addEventListener("click", (event) => {
    event.preventDefault();
    onOpen(blockId);
  });
  return button;
}
