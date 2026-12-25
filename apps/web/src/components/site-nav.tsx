import Link from "next/link";
import { Suspense } from "react";
import { currentCoach } from "@/lib/access/session";

export const NAV_ITEMS = [
  {
    href: "/leagues",
    label: "Leagues",
    blurb: "Open your league to see your roster and everyone else's.",
  },
  {
    href: "/draft",
    label: "Draft",
    blurb: "Plan your roster, then draft it live with your pool.",
  },
  { href: "/prep", label: "Prep Sheet", blurb: "Scout this week's opponent and plan the matchup." },
  { href: "/replays", label: "Replays", blurb: "Watch and annotate league replays with stats." },
  {
    href: "/graph",
    label: "Knowledge Graph",
    blurb: "Explore Pokémon data as entities and relationships.",
  },
  {
    href: "/learn",
    label: "Learn",
    blurb: "Play short battles that show a mistake, then the better play.",
  },
  { href: "/battle", label: "Battle", blurb: "Play league matches on the Showdown client." },
] as const;

export function SiteNav() {
  return (
    <header className="sticky top-0 z-10 border-b border-border bg-background/90 backdrop-blur">
      <nav className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3 text-sm">
        <Link href="/" className="font-semibold tracking-tight text-accent">
          WC Draft League
        </Link>
        <Suspense>
          <SessionLinks />
        </Suspense>
      </nav>
    </header>
  );
}

// The sections show only once a Coach is signed in; everyone else gets a sign-in link.
async function SessionLinks() {
  const coach = await currentCoach().catch(() => null);
  if (!coach) {
    return (
      <Link href="/sign-in" className="ml-auto text-muted hover:text-foreground">
        Sign in
      </Link>
    );
  }
  return (
    <>
      <ul className="flex flex-wrap gap-4 text-muted">
        {NAV_ITEMS.map((item) => (
          <li key={item.href}>
            <Link href={item.href} className="hover:text-foreground">
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
      <div className="ml-auto flex gap-4 text-muted">
        {coach.slots.some((s) => s.is_admin) && (
          <Link href="/admin" className="hover:text-foreground">
            Admin
          </Link>
        )}
        <Link href="/account" className="hover:text-foreground">
          {coach.display_name}
        </Link>
      </div>
    </>
  );
}
