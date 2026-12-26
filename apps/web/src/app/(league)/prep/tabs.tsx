"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

const TABS = [
  { href: "/prep", label: "Main view" },
  { href: "/prep/facts", label: "Matchup facts" },
] as const;

export function PrepTabs() {
  const pathname = usePathname();
  const vs = useSearchParams().get("vs");
  const withVs = (href: string) => (vs ? `${href}?vs=${encodeURIComponent(vs)}` : href);
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border">
      <nav aria-label="Prep sheet" className="flex gap-1 text-sm">
        {TABS.map(({ href, label }) => (
          <Link
            key={href}
            href={withVs(href)}
            aria-current={pathname === href ? "page" : undefined}
            className="-mb-px border-b-2 border-transparent px-3 py-2 text-muted hover:text-foreground aria-[current=page]:border-accent aria-[current=page]:text-foreground"
          >
            {label}
          </Link>
        ))}
      </nav>
      <Link
        href={withVs("/practice")}
        className="mb-2 rounded bg-accent px-3 py-1.5 text-sm font-medium text-background"
      >
        Try it out
      </Link>
    </div>
  );
}
