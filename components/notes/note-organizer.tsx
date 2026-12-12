"use client";

import { useId, useState } from "react";

const MAX_TAGS = 20;

export function normalizeTag(value: string): string {
  return value.trim().replace(/^#+/, "").replace(/\s+/g, " ").toLowerCase().slice(0, 40);
}

/**
 * The note's tags, edited in place under the title. Changes go through
 * `onChange` and save with the note. The folder has its own picker above the
 * title.
 */
export function NoteOrganizer({
  tags,
  tagSuggestions,
  editable,
  onChange,
}: {
  tags: string[];
  tagSuggestions: string[];
  editable: boolean;
  onChange: (patch: { tags?: string[] }) => void;
}) {
  const tagListId = useId();
  const [tagDraft, setTagDraft] = useState("");

  const addTag = (raw: string) => {
    const tag = normalizeTag(raw);
    setTagDraft("");
    if (!tag || tags.includes(tag) || tags.length >= MAX_TAGS) return;
    onChange({ tags: [...tags, tag] });
  };

  const removeTag = (tag: string) => onChange({ tags: tags.filter((current) => current !== tag) });

  if (!editable) {
    if (tags.length === 0) return null;
    return (
      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-ink-3">
        {tags.map((tag) => (
          <span key={tag} className="rounded-full bg-sunken px-2.5 py-1 text-ink-2">
            #{tag}
          </span>
        ))}
      </div>
    );
  }

  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
      {tags.map((tag) => (
        <span key={tag} className="inline-flex items-center gap-1 rounded-full bg-sunken py-1 pl-2.5 pr-1 text-ink-2">
          #{tag}
          <button
            type="button"
            onClick={() => removeTag(tag)}
            aria-label={`Remove tag ${tag}`}
            className="flex h-4 w-4 items-center justify-center rounded-full text-ink-3 transition hover:bg-line hover:text-ink"
          >
            ×
          </button>
        </span>
      ))}

      {tags.length < MAX_TAGS ? (
        <label className="inline-flex items-center rounded-full border border-dashed border-line-strong bg-surface px-2.5 py-1 text-ink-3 focus-within:border-ink">
          <span className="sr-only">Add a tag</span>
          <input
            list={tagListId}
            value={tagDraft}
            onChange={(event) => {
              const value = event.target.value;
              // A comma finishes a tag, as in most tag inputs.
              if (value.endsWith(",")) addTag(value.slice(0, -1));
              else setTagDraft(value);
            }}
            onBlur={() => tagDraft.trim() && addTag(tagDraft)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                addTag(tagDraft);
              }
              if (event.key === "Backspace" && !tagDraft && tags.length > 0) {
                removeTag(tags[tags.length - 1]);
              }
            }}
            placeholder="+ tag"
            className="w-16 bg-transparent text-ink outline-none placeholder:text-ink-3 focus:w-28"
            maxLength={40}
          />
          <datalist id={tagListId}>
            {tagSuggestions
              .filter((tag) => !tags.includes(tag))
              .map((tag) => (
                <option key={tag} value={tag} />
              ))}
          </datalist>
        </label>
      ) : null}
    </div>
  );
}
