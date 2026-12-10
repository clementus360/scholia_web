import * as Y from "yjs";
import { getSchema } from "@tiptap/core";
import { DOMParser as ProseMirrorDOMParser } from "@tiptap/pm/model";
import { generateUniqueIds } from "@tiptap/extension-unique-id";
import { prosemirrorJSONToYDoc } from "@tiptap/y-tiptap";
import { noteContentExtensions } from "@/components/editor/schema";
import { normalizeNoteHtml } from "@/lib/editor";

/** The Yjs fragment the editor binds to; Tiptap's Collaboration default. */
export const DOC_FIELD = "default";
/** Shared note fields that are not part of the body. */
export const META_MAP = "meta";

/**
 * Builds the first update of a note's collaborative document from its stored
 * HTML and title. Every block gets its id here, so two people opening an old
 * note cannot give the same block two different ids.
 */
export function buildSeedUpdate(html: string, title: string): Uint8Array {
  const extensions = noteContentExtensions({ collaborative: true, editable: true });
  const schema = getSchema(extensions);

  // An inert document: a shared note's HTML may come from someone else, and
  // innerHTML on a live element would run handlers like <img onerror>.
  const body = new DOMParser().parseFromString(`<body>${normalizeNoteHtml(html)}</body>`, "text/html").body;
  const parsed = ProseMirrorDOMParser.fromSchema(schema).parse(body);

  const json = generateUniqueIds(parsed.toJSON(), extensions);
  const doc = prosemirrorJSONToYDoc(schema, json, DOC_FIELD);
  doc.getMap(META_MAP).set("title", title);

  const update = Y.encodeStateAsUpdate(doc);
  doc.destroy();
  return update;
}
