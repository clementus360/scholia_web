"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { createApiKey, fetchApiKeys, revokeApiKey } from "@/lib/scholia";
import { LoadingRegion, Skeleton } from "@/components/skeleton";
import type { ApiKey, AuthScope } from "@/lib/types";

const ALL_SCOPES: AuthScope[] = ["read", "write"];

export function ApiKeysPanel() {
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [label, setLabel] = useState("");
  const [scopes, setScopes] = useState<AuthScope[]>(["read", "write"]);
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Holds the one and only copy of a freshly minted plaintext token. It is kept
  // in component state alone: the list endpoint never returns it again, and
  // writing it anywhere more durable would defeat the point of showing it once.
  const [createdKey, setCreatedKey] = useState<ApiKey | null>(null);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");

  const [keyPendingRevocation, setKeyPendingRevocation] = useState<ApiKey | null>(null);
  const [revokeError, setRevokeError] = useState<string | null>(null);
  const [isRevoking, setIsRevoking] = useState(false);

  const loadKeys = useCallback(async () => {
    setIsLoading(true);
    setListError(null);

    try {
      setKeys(await fetchApiKeys());
    } catch (error) {
      setListError(error instanceof Error ? error.message : "Failed to load API keys.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadKeys();
  }, [loadKeys]);

  const handleCreate = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const trimmedLabel = label.trim();

    if (!trimmedLabel) {
      setCreateError("Give the key a label so you can recognise it later.");
      return;
    }

    if (scopes.length === 0) {
      setCreateError("Choose at least one scope.");
      return;
    }

    setCreateError(null);
    setIsCreating(true);
    setCopyState("idle");

    try {
      const created = await createApiKey(trimmedLabel, scopes);

      setCreatedKey(created);
      setLabel("");
      await loadKeys();
    } catch (error) {
      setCreateError(error instanceof Error ? error.message : "Failed to create the API key.");
    } finally {
      setIsCreating(false);
    }
  };

  const handleRevoke = async () => {
    if (!keyPendingRevocation) {
      return;
    }

    setRevokeError(null);
    setIsRevoking(true);

    try {
      await revokeApiKey(keyPendingRevocation.id);

      // A revoked key stops working immediately, so hide the created-token
      // panel too if it was the one just revoked.
      if (createdKey?.id === keyPendingRevocation.id) {
        setCreatedKey(null);
      }

      setKeyPendingRevocation(null);
      await loadKeys();
    } catch (error) {
      setRevokeError(error instanceof Error ? error.message : "Failed to revoke the API key.");
    } finally {
      setIsRevoking(false);
    }
  };

  const handleCopyToken = async () => {
    if (!createdKey?.token) {
      return;
    }

    try {
      await navigator.clipboard.writeText(createdKey.token);
      setCopyState("copied");
    } catch {
      // Clipboard access is blocked outside secure contexts; the token is
      // selectable on screen either way.
      setCopyState("failed");
    }
  };

  const toggleScope = (scope: AuthScope) => {
    setScopes((current) =>
      current.includes(scope) ? current.filter((item) => item !== scope) : [...current, scope],
    );
  };

  return (
    <main className="min-h-[calc(100dvh-var(--site-footer-h))] w-full bg-[#fcfaf7] px-5 py-6 lg:px-8 lg:py-8">
      <div className="mx-auto w-full max-w-3xl">
        <header>
          <p className="text-xs uppercase tracking-[0.24em] text-[#b06b36]">Settings</p>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-2xl font-semibold tracking-tight text-[#1d1813]">API keys</h1>
            <Link
              href="/"
              className="rounded-full border border-black/8 bg-white px-3 py-1.5 text-xs font-medium text-[#8a7f74] transition hover:bg-[#f8f5f0]"
            >
              Back to notes
            </Link>
          </div>
          <p className="mt-2 text-sm leading-6 text-[#7e7468]">
            Long-lived keys for scripts and integrations. They act on your behalf, but they cannot
            manage keys themselves - only a signed-in session can do that.
          </p>
        </header>

        {createdKey?.token ? (
          <section className="mt-6 rounded-[24px] border border-[#e0a86a] bg-[#fff8f1] p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#a8541a]">
              Copy this now
            </p>
            <h2 className="mt-2 text-lg font-semibold text-[#1d1813]">
              {createdKey.label} is ready
            </h2>
            <p className="mt-2 text-sm leading-6 text-[#7b4b17]">
              This is the only time the key is shown. It cannot be retrieved later - if you lose it,
              revoke this key and create a new one.
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <code className="min-w-0 flex-1 overflow-x-auto rounded-xl border border-black/10 bg-white px-3 py-2.5 font-mono text-sm text-[#1d1813]">
                {createdKey.token}
              </code>
              <button
                type="button"
                onClick={() => void handleCopyToken()}
                className="rounded-xl bg-[#db6700] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#bf5b00]"
              >
                {copyState === "copied" ? "Copied" : "Copy"}
              </button>
            </div>

            {copyState === "failed" ? (
              <p className="mt-2 text-sm text-[#a53e1f]">
                Could not reach the clipboard. Select the key above and copy it manually.
              </p>
            ) : null}

            <button
              type="button"
              onClick={() => setCreatedKey(null)}
              className="mt-4 text-sm font-semibold text-[#b06b36] transition hover:text-[#db6700]"
            >
              I have saved it - hide this
            </button>
          </section>
        ) : null}

        <section className="mt-6 rounded-[24px] border border-black/8 bg-white p-5">
          <h2 className="text-lg font-semibold tracking-tight text-[#1d1813]">Create a key</h2>

          <form className="mt-4 space-y-4" onSubmit={handleCreate}>
            <div className="space-y-2">
              <label
                className="block text-xs font-semibold uppercase tracking-[0.14em] text-[#8c7b6a]"
                htmlFor="api-key-label"
              >
                Label
              </label>
              <input
                id="api-key-label"
                value={label}
                onChange={(event) => setLabel(event.target.value)}
                placeholder="Sermon prep script"
                disabled={isCreating}
                className="w-full rounded-xl border border-black/10 bg-white px-3 py-2.5 text-sm text-[#1d1813] outline-none placeholder:text-[#9d9285] focus:border-[#db6700] disabled:bg-[#f8f5f0]"
              />
            </div>

            <fieldset className="space-y-2">
              <legend className="block text-xs font-semibold uppercase tracking-[0.14em] text-[#8c7b6a]">
                Scopes
              </legend>
              <div className="flex flex-wrap gap-2">
                {ALL_SCOPES.map((scope) => {
                  const selected = scopes.includes(scope);

                  return (
                    <button
                      key={scope}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => toggleScope(scope)}
                      disabled={isCreating}
                      className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                        selected
                          ? "bg-[#db6700] text-white"
                          : "bg-[#f3e5d5] text-[#7b4b17] hover:bg-[#ecd3b4]"
                      }`}
                    >
                      {scope}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <button
              type="submit"
              disabled={isCreating}
              className="inline-flex items-center justify-center rounded-xl bg-[#db6700] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#bf5b00] disabled:cursor-not-allowed disabled:bg-[#d7b998]"
            >
              {isCreating ? "Creating..." : "Create key"}
            </button>
          </form>

          {createError ? <p className="mt-3 text-sm text-[#a53e1f]">{createError}</p> : null}
        </section>

        <section className="mt-6 rounded-[24px] border border-black/8 bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold tracking-tight text-[#1d1813]">Your keys</h2>
            <span className="rounded-full bg-[#f8f5f0] px-2 py-1 text-[11px] font-medium text-[#92877c]">
              {keys.length}
            </span>
          </div>

          {listError ? <p className="mt-3 text-sm text-[#a53e1f]">{listError}</p> : null}
          {revokeError ? <p className="mt-3 text-sm text-[#a53e1f]">{revokeError}</p> : null}

          {isLoading ? (
            <LoadingRegion label="Loading your API keys" className="mt-4 space-y-3">
              {Array.from({ length: 2 }, (_, index) => (
                <div
                  key={index}
                  className="flex items-start justify-between gap-3 rounded-2xl border border-black/6 bg-[#fffdf9] px-4 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <Skeleton className="h-3.5 w-40" />
                    <Skeleton className="mt-2 h-2.5 w-56" />
                    <Skeleton className="mt-2 h-2.5 w-28" />
                  </div>
                  <Skeleton className="h-7 w-20 rounded-full" />
                </div>
              ))}
            </LoadingRegion>
          ) : keys.length === 0 ? (
            <p className="mt-4 text-sm text-[#7e7468]">
              No API keys yet. Create one above to use Scholia from a script.
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {keys.map((apiKey) => (
                <li
                  key={apiKey.id}
                  className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-black/6 bg-[#fffdf9] px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#241d17]">{apiKey.label}</p>
                    <p className="mt-1 text-xs text-[#6f655c]">
                      {apiKey.scopes.join(", ") || "no scopes"} &middot; created{" "}
                      {formatTimestamp(apiKey.created_at)}
                    </p>
                    <p className="mt-1 text-xs text-[#aea196]">
                      {apiKey.last_used_at
                        ? `Last used ${formatTimestamp(apiKey.last_used_at)}`
                        : "Never used"}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {apiKey.active ? null : (
                      <span className="rounded-full bg-[#f1ece5] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8a7f74]">
                        Revoked
                      </span>
                    )}
                    {apiKey.active ? (
                      <button
                        type="button"
                        onClick={() => {
                          setRevokeError(null);
                          setKeyPendingRevocation(apiKey);
                        }}
                        className="rounded-full border border-[#f0c5bd] bg-[#fff3ef] px-3 py-1.5 text-xs font-medium text-[#a53e1f] transition hover:bg-[#ffe8e2]"
                      >
                        Revoke
                      </button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {keyPendingRevocation ? (
        <RevokeKeyModal
          keyLabel={keyPendingRevocation.label}
          isRevoking={isRevoking}
          onCancel={() => setKeyPendingRevocation(null)}
          onConfirm={() => void handleRevoke()}
        />
      ) : null}
    </main>
  );
}

function RevokeKeyModal({
  keyLabel,
  isRevoking,
  onCancel,
  onConfirm,
}: {
  keyLabel: string;
  isRevoking: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 px-4 py-6 backdrop-blur-[2px]">
      <div className="w-full max-w-md rounded-[28px] border border-black/8 bg-[#fffdf9] p-6">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#b06b36]">
          Are you sure?
        </p>
        <h3 className="mt-3 text-2xl font-semibold tracking-tight text-[#1d1813]">
          Revoke this key?
        </h3>
        <p className="mt-3 text-sm leading-6 text-[#6f6458]">
          &quot;{keyLabel}&quot; stops working immediately, and anything using it will start failing.
          This cannot be undone.
        </p>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={isRevoking}
            className="rounded-full border border-black/8 bg-white px-4 py-2 text-sm font-medium text-[#5e5449] transition hover:bg-[#f8f5f0] disabled:cursor-not-allowed"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isRevoking}
            className="rounded-full bg-[#b63b1f] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#9f3219] disabled:cursor-not-allowed disabled:bg-[#d3a496]"
          >
            {isRevoking ? "Revoking..." : "Revoke key"}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Timestamps are RFC 3339, which `Date` parses natively. */
function formatTimestamp(value: string): string {
  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) {
    return "unknown";
  }

  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(parsed);
}
