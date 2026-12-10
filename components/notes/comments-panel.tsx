"use client";

import { useMemo, useState } from "react";
import type { NoteComment, NoteRole } from "@/lib/types";
import { roleAtLeast } from "@/lib/scholia";

export type CommentDraft = { blockId: string; quote: string };

type Thread = { root: NoteComment; replies: NoteComment[]; orphaned: boolean };

type CommentsPanelProps = {
  comments: NoteComment[];
  error: string | null;
  loading: boolean;
  role: NoteRole;
  currentUserId: string | null;
  /** Top-level block ids in document order, for ordering and orphan detection. */
  blockIds: string[];
  activeBlockId: string | null;
  onSelectBlock: (blockId: string | null) => void;
  draft: CommentDraft | null;
  onCancelDraft: () => void;
  onStartThread: (blockId: string, quote: string, body: string) => Promise<void>;
  onReply: (parentId: number, body: string) => Promise<void>;
  onEdit: (commentId: number, body: string) => Promise<void>;
  onSetResolved: (commentId: number, resolved: boolean) => Promise<void>;
  onDelete: (commentId: number) => Promise<void>;
  onClose: () => void;
};

/**
 * Comment threads on the open note. Threads follow the order of their blocks
 * in the note; threads whose block was deleted sit at the end, with the text
 * the block had when the thread began.
 */
export function CommentsPanel({
  comments,
  error,
  loading,
  role,
  currentUserId,
  blockIds,
  activeBlockId,
  onSelectBlock,
  draft,
  onCancelDraft,
  onStartThread,
  onReply,
  onEdit,
  onSetResolved,
  onDelete,
  onClose,
}: CommentsPanelProps) {
  const [showResolved, setShowResolved] = useState(false);
  const canComment = roleAtLeast(role, "commenter");

  const threads = useMemo(() => groupThreads(comments, blockIds), [comments, blockIds]);
  const visible = threads.filter((thread) => showResolved || !thread.root.resolved_at);
  const resolvedCount = threads.filter((thread) => thread.root.resolved_at).length;

  return (
    <aside className="flex h-full min-h-0 w-full flex-col bg-white">
      <div className="flex items-center justify-between border-b border-black/6 px-4 py-3">
        <h2 className="text-sm font-semibold text-[#2b2218]">Comments</h2>
        <div className="flex items-center gap-2">
          {resolvedCount > 0 ? (
            <button
              type="button"
              onClick={() => setShowResolved((value) => !value)}
              className="rounded-full px-2 py-1 text-xs text-[#8a7f74] transition hover:bg-[#f6f2f3]"
            >
              {showResolved ? "Hide resolved" : `Show resolved (${resolvedCount})`}
            </button>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comments"
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#7b6d5c] transition hover:bg-[#f6f2f3]"
          >
            ×
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {error ? <p className="rounded-lg bg-[#ffeff1] px-3 py-2 text-xs text-[#a51f31]">{error}</p> : null}

        {draft ? (
          <div className="rounded-2xl border border-[#e8b0be] bg-[#fdf3f5] p-3">
            <BlockQuote text={draft.quote} />
            <CommentComposer
              autoFocus
              placeholder="Start a thread…"
              submitLabel="Comment"
              onSubmit={async (body) => {
                await onStartThread(draft.blockId, draft.quote, body);
                onCancelDraft();
              }}
              onCancel={onCancelDraft}
            />
          </div>
        ) : null}

        {loading && comments.length === 0 ? <p className="text-xs text-[#8a7f74]">Loading comments…</p> : null}

        {!loading && visible.length === 0 && !draft ? (
          <p className="rounded-2xl border border-dashed border-[#e2d8ca] px-4 py-6 text-center text-sm leading-6 text-[#7e7468]">
            {canComment
              ? "No comments yet. Select text in the note, or use the comment button beside a block, to start a thread."
              : "No comments on this note."}
          </p>
        ) : null}

        {visible.map((thread) => (
          <ThreadCard
            key={thread.root.id}
            thread={thread}
            active={thread.root.block_id === activeBlockId}
            canComment={canComment}
            isOwner={role === "owner"}
            currentUserId={currentUserId}
            onSelect={() => onSelectBlock(thread.orphaned ? null : thread.root.block_id)}
            onReply={onReply}
            onEdit={onEdit}
            onSetResolved={onSetResolved}
            onDelete={onDelete}
          />
        ))}
      </div>
    </aside>
  );
}

function groupThreads(comments: NoteComment[], blockIds: string[]): Thread[] {
  const order = new Map(blockIds.map((id, index) => [id, index]));
  const byRoot = new Map<number, Thread>();

  for (const comment of comments) {
    if (comment.parent_id === null) {
      byRoot.set(comment.id, { root: comment, replies: [], orphaned: !order.has(comment.block_id) });
    }
  }
  for (const comment of comments) {
    if (comment.parent_id !== null) byRoot.get(comment.parent_id)?.replies.push(comment);
  }

  return [...byRoot.values()].sort((a, b) => {
    const left = order.get(a.root.block_id) ?? Number.MAX_SAFE_INTEGER;
    const right = order.get(b.root.block_id) ?? Number.MAX_SAFE_INTEGER;
    return left - right || a.root.created_at.localeCompare(b.root.created_at);
  });
}

function ThreadCard({
  thread,
  active,
  canComment,
  isOwner,
  currentUserId,
  onSelect,
  onReply,
  onEdit,
  onSetResolved,
  onDelete,
}: {
  thread: Thread;
  active: boolean;
  canComment: boolean;
  isOwner: boolean;
  currentUserId: string | null;
  onSelect: () => void;
  onReply: (parentId: number, body: string) => Promise<void>;
  onEdit: (commentId: number, body: string) => Promise<void>;
  onSetResolved: (commentId: number, resolved: boolean) => Promise<void>;
  onDelete: (commentId: number) => Promise<void>;
}) {
  const [replying, setReplying] = useState(false);
  const resolved = Boolean(thread.root.resolved_at);

  return (
    <div
      className={`rounded-2xl border p-3 transition ${
        active ? "border-[#c97a8d] bg-[#fdf3f5]" : "border-black/8 bg-white"
      } ${resolved ? "opacity-70" : ""}`}
    >
      <button type="button" onClick={onSelect} className="block w-full text-left">
        {thread.orphaned ? (
          <p className="mb-1 text-[11px] font-medium uppercase tracking-[0.12em] text-[#a0938a]">Block deleted</p>
        ) : null}
        <BlockQuote text={thread.root.quote} />
      </button>

      <div className="mt-2 space-y-3">
        {[thread.root, ...thread.replies].map((comment) => (
          <CommentItem
            key={comment.id}
            comment={comment}
            canEdit={comment.author_user_id === currentUserId}
            canDelete={comment.author_user_id === currentUserId || isOwner}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        ))}
      </div>

      {canComment ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {replying ? (
            <CommentComposer
              autoFocus
              placeholder="Reply…"
              submitLabel="Reply"
              onSubmit={async (body) => {
                await onReply(thread.root.id, body);
                setReplying(false);
              }}
              onCancel={() => setReplying(false)}
            />
          ) : (
            <>
              {!resolved ? (
                <button
                  type="button"
                  onClick={() => setReplying(true)}
                  className="rounded-full border border-black/8 px-3 py-1 text-xs font-medium text-[#5e5449] transition hover:bg-[#f6f2f3]"
                >
                  Reply
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => void onSetResolved(thread.root.id, !resolved).catch(() => undefined)}
                className="rounded-full border border-black/8 px-3 py-1 text-xs font-medium text-[#5e5449] transition hover:bg-[#f6f2f3]"
              >
                {resolved ? "Reopen" : "Resolve"}
              </button>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}

function CommentItem({
  comment,
  canEdit,
  canDelete,
  onEdit,
  onDelete,
}: {
  comment: NoteComment;
  canEdit: boolean;
  canDelete: boolean;
  onEdit: (commentId: number, body: string) => Promise<void>;
  onDelete: (commentId: number) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);

  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <p className="truncate text-xs font-semibold text-[#2b2218]">{comment.author_name || "Former member"}</p>
        <p className="shrink-0 text-[11px] text-[#a0938a]">
          {formatWhen(comment.created_at)}
        </p>
      </div>

      {editing ? (
        <CommentComposer
          autoFocus
          initial={comment.body}
          submitLabel="Save"
          onSubmit={async (body) => {
            await onEdit(comment.id, body);
            setEditing(false);
          }}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-[#3c332a]">{comment.body}</p>
      )}

      {!editing && (canEdit || canDelete) ? (
        <div className="mt-1 flex gap-3 text-[11px] text-[#8a7f74]">
          {canEdit ? (
            <button type="button" onClick={() => setEditing(true)} className="hover:text-[#3c332a]">
              Edit
            </button>
          ) : null}
          {canDelete ? (
            <button
              type="button"
              onClick={() => {
                const message = comment.parent_id === null ? "Delete this thread and its replies?" : "Delete this reply?";
                if (window.confirm(message)) void onDelete(comment.id).catch(() => undefined);
              }}
              className="hover:text-[#a51f31]"
            >
              Delete
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function CommentComposer({
  initial = "",
  placeholder,
  submitLabel,
  autoFocus,
  onSubmit,
  onCancel,
}: {
  initial?: string;
  placeholder?: string;
  submitLabel: string;
  autoFocus?: boolean;
  onSubmit: (body: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [body, setBody] = useState(initial);
  const [sending, setSending] = useState(false);

  const submit = async () => {
    const trimmed = body.trim();
    if (!trimmed || sending) return;
    setSending(true);
    try {
      await onSubmit(trimmed);
    } catch {
      // The panel shows the error; keep the text so it can be retried.
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="mt-2 w-full">
      <textarea
        autoFocus={autoFocus}
        value={body}
        placeholder={placeholder}
        rows={3}
        onChange={(event) => setBody(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            void submit();
          }
          if (event.key === "Escape") onCancel();
        }}
        className="w-full resize-y rounded-xl border border-black/10 bg-white px-3 py-2 text-sm text-[#2b2218] outline-none focus:border-[#c97a8d]"
      />
      <div className="mt-2 flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-full px-3 py-1 text-xs font-medium text-[#8a7f74] transition hover:bg-[#f6f2f3]"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => void submit()}
          disabled={!body.trim() || sending}
          className="rounded-full bg-[#8f1b38] px-3 py-1 text-xs font-medium text-white transition hover:bg-[#7d1831] disabled:cursor-not-allowed disabled:bg-[#caa5ae]"
        >
          {sending ? "Sending…" : submitLabel}
        </button>
      </div>
    </div>
  );
}

function BlockQuote({ text }: { text: string }) {
  if (!text.trim()) {
    return <p className="border-l-2 border-[#e8b0be] pl-2 text-xs italic text-[#a0938a]">Empty block</p>;
  }
  return (
    <p className="line-clamp-2 border-l-2 border-[#e8b0be] pl-2 text-xs leading-5 text-[#6f655c]">{text}</p>
  );
}

function formatWhen(value: string): string {
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(
    new Date(value),
  );
}
