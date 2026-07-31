"use client";

import Link from "next/link";

/** Full-screen placeholder shared by loading and redirecting states. */
export function AuthSplash({ label }: { label: string }) {
  return (
    <main className="h-[calc(100dvh-var(--site-footer-h))] w-full p-0">
      <div
        role="status"
        aria-busy="true"
        className="flex h-full w-full items-center justify-center gap-3 rounded-none border border-black/6 bg-white/72 text-[#6d6357] backdrop-blur-md"
      >
        <span
          aria-hidden="true"
          className="h-2 w-2 rounded-full bg-[#db6700] motion-safe:animate-pulse"
        />
        {label}
      </div>
    </main>
  );
}

/** The centered card every auth screen is built on. */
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
    <main className="flex min-h-[calc(100dvh-var(--site-footer-h))] w-full p-0">
      <div className="flex w-full flex-1 items-center justify-center bg-[#fcfaf7] px-4 py-6">
        <section className="w-full max-w-md rounded-[24px] border border-black/8 bg-white p-6 shadow-[0_14px_34px_rgba(97,58,12,0.12)]">
          <p className="text-xs uppercase tracking-[0.22em] text-[#b06b36]">{eyebrow}</p>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight text-[#1d1813]">{title}</h1>
          {description ? (
            <p className="mt-2 text-sm leading-6 text-[#6f6458]">{description}</p>
          ) : null}

          {children}

          {footer ? (
            <div className="mt-5 border-t border-black/6 pt-4 text-sm text-[#6f6458]">{footer}</div>
          ) : null}
        </section>
      </div>
    </main>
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
    <div className="space-y-2">
      <label
        className="block text-xs font-semibold uppercase tracking-[0.14em] text-[#8c7b6a]"
        htmlFor={id}
      >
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
        className="w-full rounded-xl border border-black/10 bg-white px-3 py-2.5 text-sm text-[#1d1813] outline-none placeholder:text-[#9d9285] focus:border-[#db6700] disabled:bg-[#f8f5f0]"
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
      className="inline-flex w-full items-center justify-center rounded-xl bg-[#db6700] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#bf5b00] disabled:cursor-not-allowed disabled:bg-[#d7b998]"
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
    <p role="alert" className="mt-3 text-sm text-[#a53e1f]">
      {message}
    </p>
  );
}

export function AuthNotice({ message }: { message: string | null }) {
  if (!message) {
    return null;
  }

  return (
    <p className="mt-3 rounded-xl border border-[#e8d7c6] bg-[#fff8f1] px-3 py-2.5 text-sm leading-6 text-[#7b4b17]">
      {message}
    </p>
  );
}

export function AuthLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="font-semibold text-[#b06b36] transition hover:text-[#db6700]">
      {children}
    </Link>
  );
}

/** Visual break between the password form and the OAuth button. */
export function AuthDivider() {
  return (
    <div className="my-5 flex items-center gap-3">
      <span className="h-px flex-1 bg-black/8" />
      <span className="text-[11px] uppercase tracking-[0.18em] text-[#9d9285]">or</span>
      <span className="h-px flex-1 bg-black/8" />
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
      className="inline-flex w-full items-center justify-center gap-2.5 rounded-xl border border-black/10 bg-white px-4 py-2.5 text-sm font-semibold text-[#3c332a] transition hover:bg-[#f8f5f0] disabled:cursor-not-allowed disabled:text-[#a49a8e]"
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
