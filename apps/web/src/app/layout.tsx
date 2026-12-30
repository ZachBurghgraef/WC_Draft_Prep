import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { SiteNav } from "@/components/site-nav";
import { APPLY_SAVED_LOOK, DEFAULT_LOOK } from "@/themes";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "WC Draft League", template: "%s · WC Draft League" },
  description:
    "Draft planning, matchup prep, replays and analytics for the WC Pokémon draft league.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-colors={DEFAULT_LOOK.colors}
      data-shapes={DEFAULT_LOOK.shapes}
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: APPLY_SAVED_LOOK }} />
      </head>
      <body className="flex min-h-full flex-col font-sans">
        <SiteNav />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
      </body>
    </html>
  );
}
