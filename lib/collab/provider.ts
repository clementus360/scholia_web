import * as Y from "yjs";
import {
  Awareness,
  applyAwarenessUpdate,
  encodeAwarenessUpdate,
  removeAwarenessStates,
} from "y-protocols/awareness";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { getSupabaseClient } from "@/lib/supabase";
import { apiUrl } from "@/lib/api";
import {
  appendNoteDocUpdate,
  compactNoteDoc,
  fetchNoteDoc,
  seedNoteDoc,
} from "@/lib/scholia";
import type { DocUpdate } from "@/lib/types";
import { base64ToBytes, bytesToBase64 } from "@/lib/collab/base64";

/**
 * Live editing for one note.
 *
 * The document is a Yjs doc. Two things carry its updates, and Yjs makes both
 * safe to overlap: updates merge in any order and applying one twice is a
 * no-op.
 *
 *   - Supabase Realtime broadcast, on the private channel `note:<id>`, carries
 *     edits and cursors between the people who have the note open. Nothing is
 *     stored there.
 *   - The Scholia API stores every local edit in the note's update log, so the
 *     document survives everyone closing it. Opening a note loads that log.
 *
 * A client only ever saves the edits it made itself. Edits from others reach
 * the log through their own client.
 */

export type CollabStatus = "connecting" | "live" | "offline";

export type CollabUser = { name: string; color: string };

export type CollabPeer = { clientId: number; name: string; color: string };

type ProviderOptions = {
  noteId: number;
  /** Owners and editors. Everyone else only listens. */
  canWrite: boolean;
  user: CollabUser;
  /** Builds the first update from the note's HTML when it has no document yet. */
  buildSeed: () => Uint8Array;
  onStatus?: (status: CollabStatus) => void;
  onPeers?: (peers: CollabPeer[]) => void;
  /** Someone added, edited or resolved a comment; refetch them. */
  onCommentsChanged?: () => void;
};

/** Origins for updates that must not be saved or rebroadcast. */
const REMOTE = Symbol("remote");
const LOADED = Symbol("loaded");

const BROADCAST_DELAY_MS = 100;
const AWARENESS_DELAY_MS = 150;
const PERSIST_DELAY_MS = 800;
const PERSIST_RETRY_MS = 4000;
/** Above this many stored updates, opening the note merges them into one. */
const COMPACT_THRESHOLD = 40;
/** How long a listener waits before re-reading the log, to catch edits made
 *  before it subscribed that were not yet saved. */
const LISTENER_RESYNC_MS = 3000;

export type StartResult =
  /** The document is loaded and live. */
  | { kind: "ready" }
  /** The note has no document yet and this caller cannot create one. */
  | { kind: "no-document" };

export class NoteCollabProvider {
  readonly doc = new Y.Doc();
  readonly awareness = new Awareness(this.doc);

  private readonly options: ProviderOptions;
  private channel: RealtimeChannel | null = null;
  private destroyed = false;
  private status: CollabStatus = "connecting";

  private pendingBroadcast: Uint8Array[] = [];
  private broadcastTimer: number | null = null;
  private pendingPersist: Uint8Array[] = [];
  private persistTimer: number | null = null;
  private persisting = false;
  private awarenessChanged = new Set<number>();
  private awarenessTimer: number | null = null;
  private resyncTimer: number | null = null;

  /** Last access token seen, for the save sent while the page unloads. */
  private lastToken: string | null = null;

  private synced = false;
  private syncedListeners = new Set<() => void>();

  constructor(options: ProviderOptions) {
    this.options = options;
    this.doc.on("update", this.handleDocUpdate);
    this.awareness.on("update", this.handleAwarenessUpdate);
    this.awareness.on("change", this.emitPeers);
    window.addEventListener("pagehide", this.flushOnUnload);
  }

  get canWrite(): boolean {
    return this.options.canWrite;
  }

  /** Subscribes to the channel, then loads (or creates) the document. */
  async start(): Promise<StartResult> {
    // Subscribing first means nothing broadcast while the log loads is missed.
    await this.connect();
    if (this.destroyed) return { kind: "ready" };

    let updates = await fetchNoteDoc(this.options.noteId);

    if (updates.length === 0) {
      if (!this.options.canWrite) {
        return { kind: "no-document" };
      }
      // Built in a separate doc: if someone else seeds first, ours is thrown
      // away rather than merged in, which would duplicate the content.
      const seeded = await seedNoteDoc(this.options.noteId, bytesToBase64(this.options.buildSeed()));
      updates = seeded.updates;
    }

    if (this.destroyed) return { kind: "ready" };
    this.applyStored(updates);

    if (this.options.canWrite) {
      void this.compactIfNeeded(updates);
      this.send("sync-request", { sv: bytesToBase64(Y.encodeStateVector(this.doc)) });
    } else {
      this.resyncTimer = window.setTimeout(() => void this.resync(), LISTENER_RESYNC_MS);
    }

    return { kind: "ready" };
  }

  /* ---------------------------------------------------------------------- */
  /* The "synced" event UniqueID waits for                                  */
  /* ---------------------------------------------------------------------- */

  /**
   * The editor calls this once it has rendered the document. UniqueID holds
   * off giving blocks ids until then, or it would id an empty document.
   */
  markRendered(): void {
    if (this.synced) return;
    this.synced = true;
    for (const listener of this.syncedListeners) listener();
    this.syncedListeners.clear();
  }

  on(event: string, listener: () => void): void {
    if (event !== "synced") return;
    if (this.synced) {
      queueMicrotask(listener);
      return;
    }
    this.syncedListeners.add(listener);
  }

  off(event: string, listener: () => void): void {
    if (event === "synced") this.syncedListeners.delete(listener);
  }

  /**
   * Tells everyone else with the note open that its comments changed. Only
   * owners and editors can send on the channel, so a commenter's comments
   * reach others on their next refresh instead.
   */
  notifyCommentsChanged(): void {
    this.send("comments", {});
  }

  /* ---------------------------------------------------------------------- */

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;

    window.removeEventListener("pagehide", this.flushOnUnload);
    for (const timer of [this.broadcastTimer, this.awarenessTimer, this.persistTimer, this.resyncTimer]) {
      if (timer !== null) window.clearTimeout(timer);
    }

    // Let others drop this cursor now rather than when it times out.
    if (this.options.canWrite) {
      removeAwarenessStates(this.awareness, [this.doc.clientID], "local");
      this.flushAwareness();
      this.flushBroadcast();
    }
    void this.flushPersist();

    this.doc.off("update", this.handleDocUpdate);
    this.awareness.off("update", this.handleAwarenessUpdate);
    this.awareness.off("change", this.emitPeers);
    this.awareness.destroy();

    if (this.channel) {
      void getSupabaseClient().removeChannel(this.channel);
      this.channel = null;
    }
  }

  /* ---------------------------------------------------------------------- */
  /* Channel                                                                */
  /* ---------------------------------------------------------------------- */

  private async connect(): Promise<void> {
    const supabase = getSupabaseClient();
    const { data } = await supabase.auth.getSession();
    this.lastToken = data.session?.access_token ?? null;
    // Private channels are authorised by the access token, checked against
    // the Realtime policies in migrations/0004.
    await supabase.realtime.setAuth(this.lastToken);

    const channel = supabase.channel(`note:${this.options.noteId}`, {
      config: { private: true, broadcast: { self: false, ack: false } },
    });
    this.channel = channel;

    channel
      .on("broadcast", { event: "update" }, ({ payload }) => this.receiveUpdate(payload))
      .on("broadcast", { event: "sync-request" }, ({ payload }) => this.answerSyncRequest(payload))
      .on("broadcast", { event: "awareness" }, ({ payload }) => this.receiveAwareness(payload))
      .on("broadcast", { event: "comments" }, () => this.options.onCommentsChanged?.());

    await new Promise<void>((resolve) => {
      // Editing works without the channel (edits are still saved), so a slow
      // or refused subscription must not hold the note closed.
      const timeout = window.setTimeout(resolve, 6000);

      channel.subscribe((state) => {
        if (state === "SUBSCRIBED") {
          this.setStatus("live");
          window.clearTimeout(timeout);
          resolve();
          // After a reconnect, catch up on anything missed while away.
          if (this.options.canWrite && this.synced) {
            this.send("sync-request", { sv: bytesToBase64(Y.encodeStateVector(this.doc)) });
          }
        } else if (state === "CHANNEL_ERROR" || state === "TIMED_OUT" || state === "CLOSED") {
          if (!this.destroyed) this.setStatus("offline");
          window.clearTimeout(timeout);
          resolve();
        }
      });
    });
  }

  private send(event: string, payload: Record<string, unknown>): void {
    // Listeners are refused by the channel's insert policy; do not try.
    if (!this.channel || !this.options.canWrite) return;
    void this.channel.send({ type: "broadcast", event, payload }).catch(() => undefined);
  }

  private receiveUpdate(payload: unknown): void {
    const update = readBytes(payload, "u");
    if (update) Y.applyUpdate(this.doc, update, REMOTE);
  }

  private answerSyncRequest(payload: unknown): void {
    if (!this.options.canWrite || !this.synced) return;

    const stateVector = readBytes(payload, "sv");
    if (!stateVector) return;

    // Only what the asker is missing.
    const diff = Y.encodeStateAsUpdate(this.doc, stateVector);
    if (diff.byteLength > 2) this.send("update", { u: bytesToBase64(diff) });

    // And who is here, so a newcomer sees cursors before anyone moves.
    this.awarenessChanged.add(this.doc.clientID);
    this.scheduleAwareness();
  }

  private receiveAwareness(payload: unknown): void {
    const update = readBytes(payload, "u");
    if (update) applyAwarenessUpdate(this.awareness, update, REMOTE);
  }

  /* ---------------------------------------------------------------------- */
  /* Local edits                                                            */
  /* ---------------------------------------------------------------------- */

  private handleDocUpdate = (update: Uint8Array, origin: unknown) => {
    if (origin === REMOTE || origin === LOADED || !this.options.canWrite) return;

    this.pendingBroadcast.push(update);
    if (this.broadcastTimer === null) {
      this.broadcastTimer = window.setTimeout(() => this.flushBroadcast(), BROADCAST_DELAY_MS);
    }

    this.pendingPersist.push(update);
    this.schedulePersist(PERSIST_DELAY_MS);
  };

  private flushBroadcast(): void {
    this.broadcastTimer = null;
    if (this.pendingBroadcast.length === 0) return;
    const merged = Y.mergeUpdates(this.pendingBroadcast);
    this.pendingBroadcast = [];
    this.send("update", { u: bytesToBase64(merged) });
  }

  private schedulePersist(delay: number): void {
    if (this.persistTimer !== null || this.destroyed) return;
    this.persistTimer = window.setTimeout(() => {
      this.persistTimer = null;
      void this.flushPersist();
    }, delay);
  }

  private async flushPersist(): Promise<void> {
    if (this.persisting || this.pendingPersist.length === 0) return;

    const batch = this.pendingPersist;
    this.pendingPersist = [];
    this.persisting = true;

    try {
      await appendNoteDocUpdate(this.options.noteId, bytesToBase64(Y.mergeUpdates(batch)));
      if (this.status === "offline" && this.channel) this.setStatus("live");
    } catch {
      // Keep the edits and try again. They are also in the document, so a
      // later compaction by anyone with this tab's edits would save them too.
      this.pendingPersist = [...batch, ...this.pendingPersist];
      this.setStatus("offline");
      this.persisting = false;
      if (!this.destroyed) this.schedulePersist(PERSIST_RETRY_MS);
      return;
    }

    this.persisting = false;
    if (this.pendingPersist.length > 0) this.schedulePersist(PERSIST_DELAY_MS);
  }

  /** A last save while the tab closes. fetch keepalive outlives the page. */
  private flushOnUnload = () => {
    if (this.pendingPersist.length === 0 || !this.lastToken) return;
    const merged = Y.mergeUpdates(this.pendingPersist);
    this.pendingPersist = [];
    void fetch(apiUrl(`/notes/${this.options.noteId}/doc/updates`), {
      method: "POST",
      keepalive: true,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.lastToken}` },
      body: JSON.stringify({ data: bytesToBase64(merged) }),
    }).catch(() => undefined);
  };

  /* ---------------------------------------------------------------------- */
  /* Loading and compaction                                                 */
  /* ---------------------------------------------------------------------- */

  private applyStored(updates: DocUpdate[]): void {
    Y.transact(
      this.doc,
      () => {
        for (const update of updates) {
          Y.applyUpdate(this.doc, base64ToBytes(update.data), LOADED);
        }
      },
      LOADED,
    );
  }

  private async resync(): Promise<void> {
    this.resyncTimer = null;
    if (this.destroyed) return;
    try {
      this.applyStored(await fetchNoteDoc(this.options.noteId));
    } catch {
      // Live updates keep arriving; a missed early edit shows on next open.
    }
  }

  private async compactIfNeeded(updates: DocUpdate[]): Promise<void> {
    if (updates.length < COMPACT_THRESHOLD) return;
    try {
      // The snapshot may hold more than the named rows (edits received live
      // since), which is harmless: those rows stay, and merging twice is a
      // no-op.
      const snapshot = Y.encodeStateAsUpdate(this.doc);
      await compactNoteDoc(
        this.options.noteId,
        bytesToBase64(snapshot),
        updates.map((update) => update.id),
      );
    } catch {
      // Purely an optimisation; try again on the next open.
    }
  }

  /* ---------------------------------------------------------------------- */
  /* Awareness (cursors and who is here)                                    */
  /* ---------------------------------------------------------------------- */

  private handleAwarenessUpdate = (
    { added, updated, removed }: { added: number[]; updated: number[]; removed: number[] },
    origin: unknown,
  ) => {
    if (origin !== "local" || !this.options.canWrite) return;
    for (const id of [...added, ...updated, ...removed]) this.awarenessChanged.add(id);
    this.scheduleAwareness();
  };

  private scheduleAwareness(): void {
    if (this.awarenessTimer !== null || this.destroyed) return;
    this.awarenessTimer = window.setTimeout(() => this.flushAwareness(), AWARENESS_DELAY_MS);
  }

  private flushAwareness(): void {
    if (this.awarenessTimer !== null) window.clearTimeout(this.awarenessTimer);
    this.awarenessTimer = null;
    if (this.awarenessChanged.size === 0) return;
    const update = encodeAwarenessUpdate(this.awareness, [...this.awarenessChanged]);
    this.awarenessChanged.clear();
    this.send("awareness", { u: bytesToBase64(update) });
  }

  private emitPeers = () => {
    const peers: CollabPeer[] = [];
    this.awareness.getStates().forEach((state, clientId) => {
      if (clientId === this.doc.clientID) return;
      const user = (state as { user?: Partial<CollabUser> }).user;
      if (user?.name) peers.push({ clientId, name: user.name, color: user.color ?? "#1a1915" });
    });
    this.options.onPeers?.(peers);
  };

  private setStatus(status: CollabStatus): void {
    if (this.status === status) return;
    this.status = status;
    this.options.onStatus?.(status);
  }
}

function readBytes(payload: unknown, key: string): Uint8Array | null {
  if (!payload || typeof payload !== "object") return null;
  const value = (payload as Record<string, unknown>)[key];
  if (typeof value !== "string") return null;
  try {
    return base64ToBytes(value);
  } catch {
    return null;
  }
}
