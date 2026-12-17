"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth-provider";
import { ScholiaMark } from "@/components/auth/auth-ui";
import { AccountAvatar } from "@/components/account-avatar";
import { providerProfile } from "@/lib/account";
import { ApiKeysPanel } from "@/components/settings/api-keys-panel";
import { Skeleton } from "@/components/skeleton";
import {
  DEFAULT_TRANSLATION,
  FALLBACK_TRANSLATIONS,
  fetchTranslations,
  readPreferredTranslation,
  writePreferredTranslation,
} from "@/lib/bible";
import { deleteAccount, fetchProfile, updateDisplayName } from "@/lib/scholia";
import { getSupabaseClient } from "@/lib/supabase";
import { ApiError } from "@/lib/api";
import { readThemePreference, setThemePreference, subscribeTheme, type ThemePreference } from "@/lib/theme";

const OUTDATED_SERVER =
  "Changing your name needs a newer Scholia server than the one this page reached. Restart or redeploy the API, then reload.";

/** A 404 from a route this page relies on means the API predates it. */
function isMissingRoute(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}
import type { Translation } from "@/lib/types";

const MIN_PASSWORD_LENGTH = 8;

type Status = { kind: "idle" } | { kind: "saving" } | { kind: "saved"; message: string } | { kind: "error"; message: string };

export function SettingsPage() {
  const { session, principal } = useAuth();
  const user = session?.user ?? null;
  const email = user?.email ?? "";
  const providers = (user?.app_metadata?.providers as string[] | undefined) ?? (user?.app_metadata?.provider ? [user.app_metadata.provider as string] : []);
  const hasPassword = providers.includes("email");
  const fromProvider = providerProfile(user);
  const providerLabel = providers.includes("google") ? "Google" : "your sign-in provider";
  const [shownName, setShownName] = useState<string | null>(null);

  return (
    <main className="min-h-[calc(100dvh-var(--site-footer-h))] w-full bg-paper px-5 py-8 lg:px-8 lg:py-12">
      <div className="mx-auto w-full max-w-3xl">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/notes" className="inline-flex items-center gap-2 text-[15px] font-semibold tracking-tight text-ink">
            <ScholiaMark className="h-6 w-6" />
            Scholia
          </Link>
          <Link
            href="/notes"
            className="rounded-full border border-line bg-surface px-3.5 py-1.5 text-sm font-medium text-ink-2 transition hover:bg-sunken"
          >
            Back to notes
          </Link>
        </header>

        <div className="mt-10 flex items-center gap-4">
          <AccountAvatar
            name={shownName || fromProvider.name || email}
            avatarUrl={fromProvider.avatarUrl}
            className="h-14 w-14 text-xl"
          />
          <div className="min-w-0">
            <h1 className="text-[2rem] font-semibold leading-tight tracking-[-0.03em] text-ink">Settings</h1>
            <p className="mt-1 truncate text-[15px] text-ink-3">
              {shownName ? `${shownName} · ` : ""}
              {email || "Your account"}
            </p>
          </div>
        </div>

        <div className="mt-8 divide-y divide-line rounded-3xl border border-line bg-surface">
          <ProfileSection
            fallbackName={principal?.display_name?.trim() || fromProvider.name}
            providerName={fromProvider.name}
            providerLabel={providerLabel}
            onNameChange={setShownName}
          />
          <SignInSection email={email} providers={providers} hasPassword={hasPassword} />
          <AppearanceSection />
          <TranslationSection />
          <SessionsSection />
        </div>

        <DevelopersSection />
        <DeleteAccountSection email={email} userId={user?.id ?? null} />
      </div>
    </main>
  );
}

function Row({
  title,
  description,
  children,
}: {
  title: string;
  description: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="grid gap-4 px-5 py-6 sm:grid-cols-[14rem_1fr] sm:gap-8 sm:px-7">
      <div>
        <h2 className="text-sm font-semibold text-ink">{title}</h2>
        <p className="mt-1 text-sm leading-6 text-ink-3">{description}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

function StatusLine({ status }: { status: Status }) {
  if (status.kind === "saved") return <p role="status" className="mt-2 text-sm text-ok">{status.message}</p>;
  if (status.kind === "error") return <p role="alert" className="mt-2 text-sm text-danger">{status.message}</p>;
  return null;
}

const inputClass =
  "w-full rounded-xl border border-line bg-paper px-3.5 py-2.5 text-[15px] text-ink outline-none transition placeholder:text-ink-3 focus:border-ink focus:ring-4 focus:ring-rubric/15";
const primaryButton =
  "rounded-full bg-rubric px-4 py-2 text-sm font-medium text-on-fill transition hover:bg-rubric-2 disabled:cursor-not-allowed disabled:bg-rubric/40";
const quietButton =
  "rounded-full border border-line bg-surface px-4 py-2 text-sm font-medium text-ink-2 transition hover:bg-sunken disabled:opacity-60";

function ProfileSection({
  fallbackName,
  providerName,
  providerLabel,
  onNameChange,
}: {
  fallbackName: string;
  providerName: string;
  providerLabel: string;
  onNameChange: (name: string) => void;
}) {
  const [loaded, setLoaded] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  // The API answered, but without the profile routes: show the name it
  // knows from the sign-in, read-only, and say why it cannot be changed.
  const [isOutdated, setIsOutdated] = useState(false);

  useEffect(() => {
    let active = true;
    fetchProfile()
      .then((profile) => {
        if (!active) return;
        setLoaded(profile.displayName);
        setName(profile.displayName);
        onNameChange(profile.displayName);
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (isMissingRoute(error)) {
          setIsOutdated(true);
          setLoaded(fallbackName);
          setName(fallbackName);
          onNameChange(fallbackName);
          return;
        }
        setLoaded("");
        setStatus({ kind: "error", message: error instanceof Error ? error.message : "Could not load your profile." });
      });
    return () => {
      active = false;
    };
    // Loaded once; the fallback only matters if this first request fails.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onNameChange]);

  const trimmed = name.trim().replace(/\s+/g, " ");
  const changed = loaded !== null && trimmed !== loaded;

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!trimmed || !changed) return;
    setStatus({ kind: "saving" });
    try {
      const saved = await updateDisplayName(trimmed);
      // Also on the sign-in account, so the name travels with the session.
      await getSupabaseClient().auth.updateUser({ data: { display_name: saved } }).catch(() => undefined);
      setLoaded(saved);
      setName(saved);
      onNameChange(saved);
      setStatus({ kind: "saved", message: "Name saved." });
    } catch (error) {
      if (isMissingRoute(error)) {
        setIsOutdated(true);
        setStatus({ kind: "idle" });
        return;
      }
      setStatus({ kind: "error", message: error instanceof Error ? error.message : "Could not save your name." });
    }
  };

  return (
    <Row title="Your name" description="Shown to people you share notes with, on your comments, and on pages you publish.">
      {loaded === null ? (
        <Skeleton className="h-11 w-full rounded-xl" />
      ) : (
        <form onSubmit={save} className="flex flex-col gap-3 sm:flex-row sm:items-start">
          <label className="min-w-0 flex-1">
            <span className="sr-only">Your name</span>
            <input
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                if (status.kind !== "saving") setStatus({ kind: "idle" });
              }}
              maxLength={80}
              readOnly={isOutdated}
              placeholder="Your name"
              autoComplete="name"
              className={inputClass}
            />
            <StatusLine status={status} />
            {isOutdated ? <p className="mt-2 text-sm leading-6 text-ink-3">{OUTDATED_SERVER}</p> : null}
            {providerName && providerName !== trimmed && !isOutdated ? (
              <button
                type="button"
                onClick={() => {
                  setName(providerName);
                  setStatus({ kind: "idle" });
                }}
                className="mt-2 text-sm font-medium text-rubric hover:text-rubric-2"
              >
                Use your {providerLabel} name, {providerName}
              </button>
            ) : null}
          </label>
          <button type="submit" disabled={isOutdated || !trimmed || !changed || status.kind === "saving"} className={primaryButton}>
            {status.kind === "saving" ? "Saving..." : "Save"}
          </button>
        </form>
      )}
    </Row>
  );
}

function SignInSection({ email, providers, hasPassword }: { email: string; providers: string[]; hasPassword: boolean }) {
  const [isOpen, setIsOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  const methods = providers.map((provider) => (provider === "email" ? "email and password" : provider === "google" ? "Google" : provider));

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (password.length < MIN_PASSWORD_LENGTH) {
      setStatus({ kind: "error", message: `Use at least ${MIN_PASSWORD_LENGTH} characters.` });
      return;
    }
    if (password !== confirm) {
      setStatus({ kind: "error", message: "The two passwords do not match." });
      return;
    }
    setStatus({ kind: "saving" });
    const { error } = await getSupabaseClient().auth.updateUser({ password });
    if (error) {
      setStatus({ kind: "error", message: error.message });
      return;
    }
    setPassword("");
    setConfirm("");
    setIsOpen(false);
    setStatus({ kind: "saved", message: "Password changed. Use it the next time you sign in." });
  };

  return (
    <Row
      title="Signing in"
      description={
        methods.length > 0 ? `You sign in with ${methods.join(" or ")}.` : "How you sign in to Scholia."
      }
    >
      <p className="text-[15px] text-ink">{email}</p>
      {hasPassword ? (
        isOpen ? (
          <form onSubmit={save} className="mt-4 space-y-3">
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="New password"
              autoComplete="new-password"
              aria-label="New password"
              className={inputClass}
            />
            <input
              type="password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              placeholder="Repeat the new password"
              autoComplete="new-password"
              aria-label="Repeat the new password"
              className={inputClass}
            />
            <StatusLine status={status} />
            <div className="flex gap-2">
              <button type="submit" disabled={status.kind === "saving" || !password} className={primaryButton}>
                {status.kind === "saving" ? "Saving..." : "Change password"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  setPassword("");
                  setConfirm("");
                  setStatus({ kind: "idle" });
                }}
                className={quietButton}
              >
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <>
            <button type="button" onClick={() => setIsOpen(true)} className={`mt-4 ${quietButton}`}>
              Change password
            </button>
            <StatusLine status={status} />
          </>
        )
      ) : (
        <p className="mt-2 text-sm leading-6 text-ink-3">There is no Scholia password to change; your provider handles it.</p>
      )}
    </Row>
  );
}

const THEME_OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

function AppearanceSection() {
  const preference = useSyncExternalStore(subscribeTheme, readThemePreference, () => "system" as ThemePreference);

  return (
    <Row
      title="Appearance"
      description="System follows your device, including when it switches to dark at night. Saved on this device."
    >
      <div role="radiogroup" aria-label="Appearance" className="inline-flex rounded-full border border-line bg-sunken p-1">
        {THEME_OPTIONS.map((option) => {
          const selected = preference === option.value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => setThemePreference(option.value)}
              className={`rounded-full px-4 py-1.5 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                selected ? "bg-ink text-paper" : "text-ink-2 hover:text-ink"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </Row>
  );
}

function TranslationSection() {
  const [translations, setTranslations] = useState<Translation[]>(FALLBACK_TRANSLATIONS);
  const [current, setCurrent] = useState(() => (typeof window === "undefined" ? DEFAULT_TRANSLATION : readPreferredTranslation()));
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let active = true;
    void fetchTranslations().then((list) => {
      if (active) setTranslations(list);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <Row
      title="Bible translation"
      description="Used for verses in the study panel and for quotes you insert. Changing it in the study panel changes it here too."
    >
      <select
        value={current}
        onChange={(event) => {
          setCurrent(event.target.value);
          writePreferredTranslation(event.target.value);
          setSaved(true);
        }}
        aria-label="Bible translation"
        className={inputClass}
      >
        {translations.map((translation) => (
          <option key={translation.id} value={translation.id}>
            {translation.name} ({translation.id})
          </option>
        ))}
      </select>
      {saved ? <p role="status" className="mt-2 text-sm text-ok">Saved on this device.</p> : null}
    </Row>
  );
}

function SessionsSection() {
  const router = useRouter();
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  const signOutEverywhere = async () => {
    setStatus({ kind: "saving" });
    const { error } = await getSupabaseClient().auth.signOut({ scope: "global" });
    if (error) {
      setStatus({ kind: "error", message: error.message });
      return;
    }
    router.replace("/sign-in");
  };

  return (
    <Row
      title="Devices"
      description="Signed in on a shared or lost device? Sign out everywhere, this one included. Your notes are not affected."
    >
      <button type="button" onClick={() => void signOutEverywhere()} disabled={status.kind === "saving"} className={quietButton}>
        {status.kind === "saving" ? "Signing out..." : "Sign out on every device"}
      </button>
      <StatusLine status={status} />
    </Row>
  );
}

function DevelopersSection() {
  // Opened directly by the old /settings/api-keys address.
  const [isOpen, setIsOpen] = useState(() => typeof window !== "undefined" && window.location.hash === "#developers");

  return (
    <section id="developers" className="mt-8 scroll-mt-8 rounded-3xl border border-line bg-surface">
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        aria-expanded={isOpen}
        className="flex w-full items-center justify-between gap-4 px-5 py-5 text-left sm:px-7"
      >
        <span>
          <span className="block text-sm font-semibold text-ink">For developers: API keys</span>
          <span className="mt-1 block text-sm leading-6 text-ink-3">
            Only needed if you write your own scripts, for example to back up your notes. You can ignore this.
          </span>
        </span>
        <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" className={`h-4 w-4 shrink-0 text-ink-3 transition-transform ${isOpen ? "rotate-180" : ""}`}>
          <path strokeLinecap="round" strokeLinejoin="round" d="m4 6 4 4 4-4" />
        </svg>
      </button>
      {isOpen ? (
        <div className="border-t border-line px-5 pb-6 sm:px-7">
          <ApiKeysPanel embedded />
        </div>
      ) : null}
    </section>
  );
}

function DeleteAccountSection({ email, userId }: { email: string; userId: string | null }) {
  const [isOpen, setIsOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  const expected = email || "DELETE";
  const matches = email ? typed.trim().toLowerCase() === email.toLowerCase() : typed.trim() === "DELETE";

  const remove = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!matches) return;
    setStatus({ kind: "saving" });
    try {
      await deleteAccount(typed.trim());
    } catch (error) {
      if (isMissingRoute(error)) {
        setStatus({ kind: "error", message: "This Scholia server is too old to delete accounts. Nothing was deleted. Restart or redeploy the API, then try again." });
        return;
      }
      setStatus({ kind: "error", message: error instanceof Error ? error.message : "Could not delete your account." });
      return;
    }
    // The account is gone, and with it every session on the server. Forget
    // this browser's traces of it too: the stored session and per-user data.
    // Clearing storage and loading the page afresh, rather than signing out
    // in place, keeps the sign-in guard from sending the person to /sign-in
    // before they see that the deletion worked.
    try {
      for (const key of Object.keys(window.localStorage)) {
        const isSession = key.startsWith("sb-") && (key.endsWith("-auth-token") || key.endsWith("-auth-token-code-verifier"));
        if (isSession || (userId && key.endsWith(`:${userId}`))) window.localStorage.removeItem(key);
      }
    } catch {
      // No access to storage: the stored session fails on its next refresh.
    }
    window.location.replace("/?account=deleted");
  };

  return (
    <section className="mt-8 rounded-3xl border border-danger/30 bg-surface px-5 py-6 sm:px-7">
      <h2 className="text-sm font-semibold text-danger">Delete account</h2>
      <p className="mt-1 max-w-xl text-sm leading-6 text-ink-3">
        Permanently deletes your account, every note you own (including ones you shared with others), your folders,
        published pages and API keys. Notes others shared with you are not affected; your comments on them stay, without
        your name. This cannot be undone, so export anything you want to keep first.
      </p>

      {isOpen ? (
        <form onSubmit={remove} className="mt-4 max-w-md space-y-3">
          <label className="block text-sm text-ink-2">
            Type <span className="font-semibold text-ink">{expected}</span> to confirm
            <input
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              autoComplete="off"
              spellCheck={false}
              className={`mt-2 ${inputClass}`}
            />
          </label>
          <StatusLine status={status} />
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={!matches || status.kind === "saving"}
              className="rounded-full bg-danger px-4 py-2 text-sm font-medium text-on-fill transition hover:bg-danger/90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {status.kind === "saving" ? "Deleting..." : "Delete my account"}
            </button>
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                setTyped("");
                setStatus({ kind: "idle" });
              }}
              className={quietButton}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="mt-4 rounded-full border border-danger/40 bg-surface px-4 py-2 text-sm font-medium text-danger transition hover:bg-danger-soft"
        >
          Delete account…
        </button>
      )}
    </section>
  );
}
