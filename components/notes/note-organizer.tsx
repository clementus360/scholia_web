"use client";

import { useId, useState } from "react";

const MAX_TAGS = 20;

export function normalizeTag(value: string): string {
  return value.trim().replace(/^#+/, "").replace(/\s+/g, " ").toLowerCase().slice(0, 40);
}

/**
 * The note's folder (a sermon series, a book study...) and its tags, edited in
 * place under the title. Changes go through `onChange` and save with the note.
 */
export function NoteOrganizer({
  folder,
  tags,
  folderSuggestions,
  tagSuggestions,
  editable,
  onChange,
}: {
  folder: string;
  tags: string[];
  folderSuggestions: string[];
  tagSuggestions: string[];
  editable: boolean;
  onChange: (patch: { folder?: string; tags?: string[] }) => void;
}) {
  const folderListId = useId();
  const tagListId = useId();
  const [folderDraft, setFolderDraft] = useState(folder);
  const [previousFolder, setPreviousFolder] = useState(folder);
  const [tagDraft, setTagDraft] = useState("");

  // Follow the note when it changes underneath (another note opened, a
  // collaborator's edit) without fighting the person typing.
  if (folder !== previousFolder) {
    setPreviousFolder(folder);
    setFolderDraft(folder);
  }

  const commitFolder = () => {
    const next = folderDraft.trim().slice(0, 80);
    if (next !== folder) onChange({ folder: next });
    else setFolderDraft(folder);
  };

  const addTag = (raw: string) => {
    const tag = normalizeTag(raw);
    setTagDraft("");
    if (!tag || tags.includes(tag) || tags.length >= MAX_TAGS) return;
    onChange({ tags: [...tags, tag] });
  };

  const removeTag = (tag: string) => onChange({ tags: tags.filter((current) => current !== tag) });

  if (!editable) {
    if (!folder && tags.length === 0) return null;
    return (
      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-ink-3">
        {folder ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-1">
            <FolderGlyph /> {folder}
          </span>
        ) : null}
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
      <label className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-ink-3 focus-within:border-ink">
        <FolderGlyph />
        <span className="sr-only">Folder or series</span>
        <input
          list={folderListId}
          value={folderDraft}
          onChange={(event) => setFolderDraft(event.target.value)}
          onBlur={commitFolder}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              (event.target as HTMLInputElement).blur();
            }
            if (event.key === "Escape") {
              setFolderDraft(folder);
              (event.target as HTMLInputElement).blur();
            }
          }}
          placeholder="Add to folder or series"
          className="w-40 bg-transparent text-ink outline-none placeholder:text-ink-3"
          maxLength={80}
        />
        <datalist id={folderListId}>
          {folderSuggestions.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      </label>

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

function FolderGlyph() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" className="h-3.5 w-3.5 shrink-0">
      <path strokeLinejoin="round" d="M2 4.5A1.5 1.5 0 0 1 3.5 3h2.6l1.4 1.5h5A1.5 1.5 0 0 1 14 6v5.5A1.5 1.5 0 0 1 12.5 13h-9A1.5 1.5 0 0 1 2 11.5z" />
    </svg>
  );
}
