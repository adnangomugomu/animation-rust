import type { Metadata } from "next";
import { Poppins } from "next/font/google";
import Link from "next/link";
import "./globals.css";
import ThemeToggle from "@/components/ThemeToggle";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-poppins",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Animasi Creator — Pipeline Animasi 3D",
  description:
    "Kelola projek animasi 3D: referensi, modeling, texture, rigging, animasi, dan render.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" className={poppins.variable} suppressHydrationWarning>
      <body className="min-h-screen bg-canvas text-ink">
        <header className="sticky top-0 z-30 border-b border-line bg-canvas/90 backdrop-blur">
          <div className="mx-auto flex h-16 w-[92%] items-center justify-between lg:w-[80%]">
            <Link href="/" className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand text-brand-ink">
                <svg
                  viewBox="0 0 24 24"
                  width="20"
                  height="20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 2.8 20 7.4v9.2L12 21.2 4 16.6V7.4L12 2.8Z" />
                  <path d="M4 7.4 12 12l8-4.6" />
                  <path d="M12 12v9.2" />
                </svg>
              </span>
              <span className="text-base font-semibold">Animasi Creator</span>
            </Link>
            <nav className="flex items-center gap-3">
              <Link
                href="/"
                className="rounded-lg px-3 py-2 text-sm font-medium text-muted transition-colors hover:bg-elevated hover:text-ink"
              >
                Projek
              </Link>
              <ThemeToggle />
              <Link
                href="/projects/new"
                className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-brand-ink transition-opacity hover:opacity-90"
              >
                Projek Baru
              </Link>
            </nav>
          </div>
        </header>
        <main className="mx-auto w-[92%] py-10 lg:w-[80%]">{children}</main>
      </body>
    </html>
  );
}
