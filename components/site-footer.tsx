import Link from "next/link";

const LINKS = [
  { href: "/credits", label: "Sources & licenses" },
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
];

/**
 * Rendered under every page from the root layout. It is deliberately slim: the
 * studio is a full-height app shell, and this bar has to sit beneath it without
 * taking room the editor needs.
 */
export function SiteFooter() {
  return (
    // The height is fixed and the row never wraps: `--site-footer-h` in
    // globals.css encodes it, and full-height screens subtract exactly that.
    <footer className="h-10 w-full shrink-0 border-t border-black/6 bg-white/60 px-5 backdrop-blur-md lg:px-7">
      <div className="mx-auto flex h-full w-full max-w-5xl items-center justify-between gap-x-5 text-xs text-[#8a7f74]">
        <p className="hidden truncate sm:block">A free Bible study tool, built on open data.</p>
        <nav
          aria-label="Legal"
          className="flex w-full items-center justify-between gap-x-5 sm:w-auto sm:justify-end"
        >
          {LINKS.map((link) => (
            <Link key={link.href} href={link.href} className="transition hover:text-[#8f1b38]">
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
