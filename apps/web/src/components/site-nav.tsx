import Link from "next/link";
import { Suspense } from "react";
import { SectionLinks, SectionPages } from "@/components/section-links";
import { loadSite } from "@/lib/site-map/load";

export function SiteNav() {
  return (
    <>
      <header className="top-0 z-10 border-b border-border bg-background/90 backdrop-blur sm:sticky">
        <nav
          aria-label="Site"
          className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 text-sm"
        >
          <Link href="/" className="font-semibold tracking-tight text-accent">
            WC Draft League
          </Link>
          <Suspense>
            <SessionLinks />
          </Suspense>
        </nav>
      </header>
      <Suspense>
        <Pages />
      </Suspense>
    </>
  );
}

// The sections show only once a Coach is signed in; everyone else gets a sign-in link.
async function SessionLinks() {
  const site = await loadSite();
  if (!site) {
    return (
      <Link href="/sign-in" className="ml-auto text-muted hover:text-foreground">
        Sign in
      </Link>
    );
  }
  const { coach, sections } = site;
  return (
    <>
      <SectionLinks sections={sections} />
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

async function Pages() {
  const site = await loadSite();
  return site && <SectionPages sections={site.sections} />;
}
