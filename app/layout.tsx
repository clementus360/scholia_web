import type { Metadata } from "next";
import { Caveat, Geist_Mono, Hanken_Grotesk, Newsreader } from "next/font/google";
import { AuthProvider } from "@/components/auth-provider";
import { SiteFooter } from "@/components/site-footer";
import "./globals.css";

// Three faces, each with one job: Hanken Grotesk for the interface,
// Newsreader for Scripture and anything meant to be read slowly, and Caveat
// for the handwritten margin notes ("scholia") the brand is named after.
const sans = Hanken_Grotesk({
  variable: "--font-ui",
  subsets: ["latin", "latin-ext"],
});

const serif = Newsreader({
  variable: "--font-read",
  subsets: ["latin", "latin-ext"],
  style: ["normal", "italic"],
});

const hand = Caveat({
  variable: "--font-hand",
  subsets: ["latin"],
  weight: ["500", "600"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Scholia",
  description:
    "Write sermons and Bible studies with Scripture beside you: verses inline, Hebrew and Greek word study, collaboration, export and publishing.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${sans.variable} ${serif.variable} ${hand.variable} ${geistMono.variable} h-full antialiased`}>
      {/* The body is the flex column every page's <main> stretches into, so the
          footer can sit under the full-height studio without pushing the
          viewport into a scroll. */}
      <body className="min-h-dvh flex flex-col">
        <AuthProvider>{children}</AuthProvider>
        <SiteFooter />
      </body>
    </html>
  );
}
