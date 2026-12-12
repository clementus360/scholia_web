/**
 * Note HTML is written by people, including people a note is shared with, so
 * it is never rendered raw outside the editor (whose schema already drops
 * anything it does not know). This allow list mirrors the editor's schema:
 * what the editor can produce survives, and nothing else does.
 */
import sanitizeHtml from "sanitize-html";

const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    "p", "br", "h1", "h2", "h3", "strong", "b", "em", "i", "u", "s", "del", "code", "pre",
    "mark", "sup", "a", "ul", "ol", "li", "blockquote", "hr", "div", "span", "label", "input",
  ],
  allowedAttributes: {
    a: ["href", "title", "rel", "target"],
    mark: ["data-color", "style"],
    blockquote: ["class", "data-label", "data-verse-id"],
    span: ["class"],
    div: ["class", "data-callout"],
    ul: ["data-type"],
    li: ["data-type", "data-checked"],
    input: ["type", "checked", "disabled"],
    code: ["class"],
    pre: ["class"],
    ol: ["start"],
    sup: ["class"],
  },
  allowedClasses: {
    blockquote: ["verse-quote"],
    span: ["verse-quote-reference", "verse-quote-text", "callout-icon"],
    sup: ["verse-quote-number"],
    div: ["callout", "callout-body", "callout-note", "callout-insight", "callout-question", "callout-application"],
  },
  allowedStyles: {
    mark: { "background-color": [/^#[0-9a-f]{3,8}$/i, /^rgb\([\d\s,.]+\)$/i] },
  },
  allowedSchemes: ["http", "https", "mailto"],
  transformTags: {
    a: sanitizeHtml.simpleTransform("a", { rel: "noopener noreferrer nofollow", target: "_blank" }),
    // Task checkboxes are shown, never clicked.
    input: (tagName, attribs) => ({
      tagName,
      attribs: { type: "checkbox", disabled: "", ...(attribs.checked !== undefined ? { checked: "" } : {}) },
    }),
  },
  exclusiveFilter: (frame) => frame.tag === "input" && frame.attribs.type !== "checkbox",
};

export function sanitizeNoteHtml(html: string): string {
  return sanitizeHtml(html ?? "", OPTIONS);
}
