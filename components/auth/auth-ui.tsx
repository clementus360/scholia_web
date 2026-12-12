"use client";

import Link from "next/link";
import { OnboardingCarousel } from "@/components/auth/onboarding-carousel";

/** Full-screen placeholder shared by loading and redirecting states. */
export function AuthSplash({ label }: { label: string }) {
  return (
    <main className="h-[calc(100dvh-var(--site-footer-h))] w-full bg-paper p-0">
      <div role="status" aria-busy="true" className="flex h-full w-full items-center justify-center gap-3 text-sm text-ink-2">
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-ink motion-safe:animate-pulse" />
        {label}
      </div>
    </main>
  );
}

/**
 * Every auth screen: the form on one side, a short tour of Scholia on the
 * other. On phones the tour folds into a compact card under the form, so the
 * form is always the first thing on screen.
 */
export function AuthShell({
  eyebrow,
  title,
  description,
  children,
  footer,
}: {
  eyebrow: string;
  title: string;
  description?: React.ReactNode;
  children?: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <main className="flex min-h-[calc(100dvh-var(--site-footer-h))] w-full bg-surface p-0">
      <div className="flex w-full flex-1 flex-col lg:flex-row">
        <div className="flex w-full flex-1 flex-col px-5 py-6 sm:px-10 lg:w-1/2 lg:px-14 lg:py-10 xl:px-20">
          <Wordmark className="self-start" />

          <div className="flex flex-1 items-center justify-center py-12">
            <section className="w-full max-w-[25rem]">
              <Badge>{eyebrow}</Badge>
              <h1 className="mt-5 text-[2rem] font-semibold leading-[1.1] tracking-[-0.03em] text-balance text-ink sm:text-[2.5rem]">
                {title}
              </h1>
              {description ? <p className="mt-3 text-[15px] leading-6 text-ink-2">{description}</p> : null}

              <div className="mt-2">{children}</div>

              {footer ? <div className="mt-8 border-t border-line pt-5 text-sm text-ink-2">{footer}</div> : null}
            </section>
          </div>

          <div className="lg:hidden">
            <OnboardingCarousel compact />
          </div>
        </div>

        <div className="hidden p-3 lg:block lg:w-1/2">
          <div className="sticky top-3 h-[calc(100dvh-var(--site-footer-h)-1.5rem)]">
            <OnboardingCarousel />
          </div>
        </div>
      </div>
    </main>
  );
}

/** The logo and name, linking home. */
export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <Link href="/" className={`inline-flex items-center gap-2 text-[17px] font-semibold tracking-tight text-ink ${className}`}>
      <ScholiaMark />
      Scholia
    </Link>
  );
}

/** A small section label: a dot and a few words, in sentence case. */
export function Badge({ children, tone = "light" }: { children: React.ReactNode; tone?: "light" | "dark" }) {
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-[13px] font-medium ${
        tone === "dark" ? "bg-white/10 text-paper" : "border border-line bg-surface text-ink-2"
      }`}
    >
      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${tone === "dark" ? "bg-rubric-light" : "bg-rubric"}`} />
      {children}
    </span>
  );
}

/** The mark: lines of text with a note in the margin, in rubric. */
export function ScholiaMark({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" className={className}>
      <circle cx="16" cy="16" r="16" fill="#8f1b38" />
      <path d="M8.5 11.5h10M8.5 16h10M8.5 20.5h7" stroke="#f4f2ec" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M22.5 9.5v13" stroke="#f0a5b8" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function AuthField({
  id,
  label,
  type,
  value,
  autoComplete,
  placeholder,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  type: "email" | "password" | "text";
  value: string;
  autoComplete?: string;
  placeholder?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <label className="block text-sm font-medium text-ink" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        name={id}
        type={type}
        value={value}
        autoComplete={autoComplete}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-xl border border-line-strong bg-surface px-3.5 py-3 text-[15px] text-ink outline-none transition placeholder:text-[#a8a397] focus:border-ink focus:ring-4 focus:ring-rubric/15 disabled:bg-sunken"
      />
    </div>
  );
}

export function AuthSubmitButton({
  children,
  disabled,
}: {
  children: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="submit"
      disabled={disabled}
      className="inline-flex w-full items-center justify-center rounded-full bg-rubric px-5 py-3 text-[15px] font-medium text-paper transition hover:bg-rubric-2 disabled:cursor-not-allowed disabled:bg-rubric/40"
    >
      {children}
    </button>
  );
}

export function AuthError({ message }: { message: string | null }) {
  if (!message) {
    return null;
  }

  return (
    <p role="alert" className="mt-3 text-sm text-danger">
      {message}
    </p>
  );
}

export function AuthNotice({ message }: { message: string | null }) {
  if (!message) {
    return null;
  }

  return <p className="mt-4 rounded-xl bg-rubric-soft px-3.5 py-3 text-sm leading-6 text-ink">{message}</p>;
}

export function AuthLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="font-medium text-ink underline decoration-line-strong underline-offset-4 transition hover:decoration-ink"
    >
      {children}
    </Link>
  );
}

/** Visual break between the password form and the OAuth button. */
export function AuthDivider() {
  return (
    <div className="my-6 flex items-center gap-3">
      <span className="h-px flex-1 bg-line" />
      <span className="text-sm text-ink-3">or</span>
      <span className="h-px flex-1 bg-line" />
    </div>
  );
}

export function GoogleButton({
  label,
  disabled,
  onClick,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex w-full items-center justify-center gap-2.5 rounded-full border border-line-strong bg-surface px-5 py-3 text-[15px] font-medium text-ink transition hover:border-ink disabled:cursor-not-allowed disabled:text-ink-3"
    >
      <GoogleIcon />
      {label}
    </button>
  );
}

function GoogleIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 18 18" className="h-4 w-4">
      <path
        fill="#4285F4"
        d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62Z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18Z"
      />
      <path
        fill="#FBBC05"
        d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33Z"
      />
      <path
        fill="#EA4335"
        d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58Z"
      />
    </svg>
  );
}
