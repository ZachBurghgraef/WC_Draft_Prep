"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { whereIs, type SiteSection } from "@/lib/site-map/sections";

const LINK = "text-muted hover:text-foreground aria-[current]:text-foreground";

/** The header's links to the four sections, with the open one marked. */
export function SectionLinks({ sections }: { sections: SiteSection[] }) {
  const here = whereIs(sections, usePathname());
  return (
    <ul className="order-last flex w-full flex-wrap gap-x-4 gap-y-1 sm:order-none sm:w-auto">
      {sections.map((section) => (
        <li key={section.href}>
          <Link
            href={section.href}
            aria-current={section === here?.section ? "true" : undefined}
            className={LINK}
          >
            {section.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** The open section's own pages, under the header. */
export function SectionPages({ sections }: { sections: SiteSection[] }) {
  const here = whereIs(sections, usePathname());
  if (!here || here.section.pages.length === 0) return null;
  return (
    <nav aria-label={here.section.label} className="border-b border-border bg-surface text-sm">
      <ul className="mx-auto flex max-w-6xl flex-wrap gap-x-5 gap-y-1 px-4 py-2">
        {here.section.pages.map((page) => (
          <li key={page.href}>
            <Link
              href={page.href}
              aria-current={page === here.page ? "page" : undefined}
              className={LINK}
            >
              {page.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
