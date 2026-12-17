"use client";

import { useEffect, useState } from "react";
import {
  deleteInvite,
  deleteShareLink,
  fetchSharing,
  publicNoteUrl,
  publishNote,
  removeMember,
  unpublishNote,
  setShareLink,
  shareLinkUrl,
  shareNoteByEmail,
  updateMemberRole,
} from "@/lib/scholia";
import type { ShareableRole, SharingState } from "@/lib/types";

const ROLE_OPTIONS: Array<{ value: ShareableRole; label: string; description: string }> = [
  { value: "viewer", label: "Can view", description: "Read the note" },
  { value: "commenter", label: "Can comment", description: "Read and comment" },
  { value: "editor", label: "Can edit", description: "Edit alongside you" },
];

/** Owner-only: who a note is shared with, by email and by link. */
export function ShareDialog({
  noteId,
  noteTitle,
  onClose,
  onPublishedChange,
}: {
  noteId: number;
  noteTitle: string;
  onClose: () => void;
  /** Tells the studio when the note gains or loses its public page. */
  onPublishedChange?: (published: boolean) => void;
}) {
  const [sharing, setSharing] = useState<SharingState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<ShareableRole>("editor");
  const [linkRole, setLinkRole] = useState<ShareableRole>("viewer");
  const [copied, setCopied] = useState(false);
  const [publicCopied, setPublicCopied] = useState(false);

  useEffect(() => {
    let active = true;
    fetchSharing(noteId)
      .then((state) => {
        if (!active) return;
        setSharing(state);
        if (state.link) setLinkRole(state.link.role);
      })
      .catch((err: unknown) => active && setError(err instanceof Error ? err.message : "Could not load sharing."));
    return () => {
      active = false;
    };
  }, [noteId]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const run = async (action: () => Promise<SharingState>, success?: string) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const next = await action();
      setSharing(next);
      if (next.link) setLinkRole(next.link.role);
      if (success) setNotice(success);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "That did not work. Try again.");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const invite = async () => {
    const address = email.trim().toLowerCase();
    if (!address) return;
    const ok = await run(() => shareNoteByEmail(noteId, address, inviteRole));
    if (ok) {
      setEmail("");
      setNotice(`Shared with ${address}.`);
    }
  };

  const publish = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const publication = await publishNote(noteId);
      setSharing((current) => (current ? { ...current, publication } : current));
      onPublishedChange?.(true);
      setNotice("Published. Anyone with the link can read this note - no account needed.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not publish the note.");
    } finally {
      setBusy(false);
    }
  };

  const unpublish = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await unpublishNote(noteId);
      setSharing((current) => (current ? { ...current, publication: null } : current));
      onPublishedChange?.(false);
      setNotice("Unpublished. The public link no longer works.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not unpublish the note.");
    } finally {
      setBusy(false);
    }
  };

  const copyPublicLink = async () => {
    if (!sharing?.publication) return;
    try {
      await navigator.clipboard.writeText(publicNoteUrl(sharing.publication.token));
      setPublicCopied(true);
      window.setTimeout(() => setPublicCopied(false), 1800);
    } catch {
      setError("Could not copy. Select the link and copy it instead.");
    }
  };

  const copyLink = async () => {
    if (!sharing?.link) return;
    try {
      await navigator.clipboard.writeText(shareLinkUrl(sharing.link.token));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Could not copy. Select the link and copy it instead.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 px-4 py-6-[2px]"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-dialog-title"
        className="flex max-h-full w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-line bg-paper"
      >
        <div className="flex items-start justify-between gap-4 px-6 pt-6">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-ink">Share</p>
            <h3 id="share-dialog-title" className="mt-2 truncate text-xl font-semibold tracking-tight text-ink">
              {noteTitle || "Untitled Note"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-lg text-ink-3 transition hover:bg-sunken"
          >
            ×
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">
          {/* By email */}
          <form
            className="mt-5 flex flex-wrap gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              void invite();
            }}
          >
            <input
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="Email address"
              aria-label="Email address to share with"
              className="min-w-0 flex-1 rounded-full border border-line-strong bg-surface px-4 py-2 text-sm outline-none focus:border-ink"
            />
            <RoleSelect value={inviteRole} onChange={setInviteRole} label="Role for this person" />
            <button
              type="submit"
              disabled={busy || !email.trim()}
              className="rounded-full bg-rubric px-4 py-2 text-sm font-medium text-on-fill transition hover:bg-rubric-2 disabled:cursor-not-allowed disabled:bg-rubric/40"
            >
              Share
            </button>
          </form>
          <p className="mt-2 text-xs leading-5 text-ink-3">
            No email is sent. If they do not have an account yet, the note appears under &ldquo;Shared with me&rdquo;
            once they sign up with this address. You can also send them the link below.
          </p>

          {error ? <p className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p> : null}
          {notice ? <p className="mt-3 rounded-lg bg-ok-soft px-3 py-2 text-sm text-ok">{notice}</p> : null}

          {/* People */}
          <h4 className="mt-6 text-xs font-semibold text-ink-3">People with access</h4>
          {!sharing ? (
            <p className="mt-3 text-sm text-ink-3">Loading…</p>
          ) : (
            <ul className="mt-2 divide-y divide-line">
              <li className="flex items-center justify-between py-2.5 text-sm">
                <span className="text-ink">You</span>
                <span className="text-xs text-ink-3">Owner</span>
              </li>
              {sharing.members.map((member) => (
                <li key={member.user_id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm text-ink">{member.display_name || member.email}</p>
                    {member.display_name ? (
                      <p className="truncate text-xs text-ink-3">{member.email}</p>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <RoleSelect
                      value={member.role}
                      label={`Role for ${member.email}`}
                      disabled={busy}
                      onChange={(role) => void run(() => updateMemberRole(noteId, member.user_id, role))}
                    />
                    <RemoveButton
                      label={`Remove ${member.email}`}
                      disabled={busy}
                      onClick={() => void run(() => removeMember(noteId, member.user_id))}
                    />
                  </div>
                </li>
              ))}
              {sharing.invites.map((invite) => (
                <li key={`invite-${invite.id}`} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm text-ink">{invite.email}</p>
                    <p className="text-xs text-ink-3">Invited · no account yet</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <RoleSelect
                      value={invite.role}
                      label={`Role for ${invite.email}`}
                      disabled={busy}
                      onChange={(role) => void run(() => shareNoteByEmail(noteId, invite.email, role))}
                    />
                    <RemoveButton
                      label={`Cancel the invitation to ${invite.email}`}
                      disabled={busy}
                      onClick={() => void run(() => deleteInvite(noteId, invite.id))}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}

          {/* Public page */}
          <h4 className="mt-6 text-xs font-semibold text-ink-3">Publish to the web</h4>
          {sharing?.publication ? (
            <div className="mt-2 rounded-2xl border border-line bg-paper p-3">
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={publicNoteUrl(sharing.publication.token)}
                  aria-label="Public link"
                  onFocus={(event) => event.target.select()}
                  className="min-w-0 flex-1 rounded-full border border-line-strong bg-surface px-3 py-2 text-xs text-ink outline-none"
                />
                <button
                  type="button"
                  onClick={() => void copyPublicLink()}
                  className="shrink-0 rounded-full bg-ok px-3.5 py-2 text-xs font-medium text-on-fill transition hover:bg-ok/90"
                >
                  {publicCopied ? "Copied" : "Copy"}
                </button>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <a
                  href={publicNoteUrl(sharing.publication.token)}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-full border border-line-strong bg-surface px-3 py-1.5 text-xs font-medium text-ink-2 hover:bg-sunken"
                >
                  Open page
                </a>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(`${noteTitle || "A note"}\n${publicNoteUrl(sharing.publication.token)}`)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-full border border-line-strong bg-surface px-3 py-1.5 text-xs font-medium text-ink-2 hover:bg-sunken"
                >
                  Send on WhatsApp
                </a>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void unpublish()}
                  className="ml-auto rounded-full px-3 py-1.5 text-xs font-medium text-danger transition hover:bg-danger-soft"
                >
                  Unpublish
                </button>
              </div>
              <p className="mt-2 text-xs leading-5 text-ink-3">
                The page shows the latest saved version, with verses you can hover to read. Readers cannot edit or
                comment.
              </p>
            </div>
          ) : (
            <div className="mt-2 rounded-2xl border border-line bg-surface p-3">
              <p className="text-xs leading-5 text-ink-3">
                Give this note a public page anyone can read without an account - for your congregation, a small
                group or a blog. You can unpublish at any time.
              </p>
              <button
                type="button"
                disabled={busy || !sharing}
                onClick={() => void publish()}
                className="mt-2 rounded-full bg-ok px-4 py-1.5 text-sm font-medium text-on-fill transition hover:bg-ok/90 disabled:opacity-60"
              >
                Publish
              </button>
            </div>
          )}

          {/* Link */}
          <h4 className="mt-6 text-xs font-semibold text-ink-3">Invite link (sign-in required)</h4>
          {sharing?.link ? (
            <div className="mt-2 rounded-2xl border border-line bg-surface p-3">
              <div className="flex gap-2">
                <input
                  readOnly
                  value={shareLinkUrl(sharing.link.token)}
                  aria-label="Share link"
                  onFocus={(event) => event.target.select()}
                  className="min-w-0 flex-1 rounded-full border border-line-strong bg-paper px-3 py-1.5 text-xs text-ink-2 outline-none"
                />
                <button
                  type="button"
                  onClick={() => void copyLink()}
                  className="rounded-full bg-rubric px-3 py-1.5 text-xs font-medium text-on-fill transition hover:bg-rubric-2"
                >
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs text-ink-2">
                  Anyone signed in with the link
                  <RoleSelect
                    value={linkRole}
                    label="Role given by the link"
                    disabled={busy}
                    onChange={(role) => void run(() => setShareLink(noteId, role))}
                  />
                </div>
                <div className="flex gap-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void run(() => setShareLink(noteId, linkRole, true), "New link created. The old one no longer works.")
                    }
                    className="rounded-full px-2.5 py-1 text-xs text-ink-3 transition hover:bg-sunken hover:text-ink"
                  >
                    Reset link
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void run(() => deleteShareLink(noteId), "Link turned off.")}
                    className="rounded-full px-2.5 py-1 text-xs text-ink-3 transition hover:bg-danger-soft hover:text-danger"
                  >
                    Turn off
                  </button>
                </div>
              </div>
              <p className="mt-2 text-xs leading-5 text-ink-3">
                People who open it are added under People with access. Turning the link off or resetting it does
                not remove them.
              </p>
            </div>
          ) : (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <RoleSelect value={linkRole} onChange={setLinkRole} label="Role given by the link" />
              <button
                type="button"
                disabled={busy || !sharing}
                onClick={() => void run(() => setShareLink(noteId, linkRole))}
                className="rounded-full border border-line-strong bg-surface px-4 py-1.5 text-sm font-medium text-ink-2 transition hover:bg-sunken"
              >
                Create link
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function RoleSelect({
  value,
  onChange,
  label,
  disabled,
}: {
  value: ShareableRole;
  onChange: (role: ShareableRole) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <select
      value={value}
      aria-label={label}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value as ShareableRole)}
      className="rounded-full border border-line-strong bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-ink"
    >
      {ROLE_OPTIONS.map((option) => (
        <option key={option.value} value={option.value} title={option.description}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

function RemoveButton({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex h-7 w-7 items-center justify-center rounded-full text-ink-3 transition hover:bg-danger-soft hover:text-danger"
    >
      ×
    </button>
  );
}
