import Link from "next/link";
import { Suspense } from "react";
import { DiscordButton } from "@/components/discord-button";
import { LocalTime } from "@/components/local-time";
import { SignInPanel } from "@/components/sign-in-panel";
import { loadSite } from "@/lib/site-map/load";
import { nextStep } from "@/lib/site-map/sections";

export default function HomePage() {
  return (
    <Suspense>
      <Home />
    </Suspense>
  );
}

// Anyone who isn't signed in sees only the sign-in panel (.scratch/site-structure/spec.md).
async function Home() {
  const site = await loadSite();
  if (!site) {
    return (
      <SignInPanel>
        <DiscordButton href="/auth/discord/start?next=%2F" />
      </SignInPanel>
    );
  }
  const next = nextStep(site.season);
  const isAdmin = site.coach.slots.some((s) => s.is_admin);
  const signedUp = isAdmin ? (site.season?.sign_ups.length ?? 0) : 0;
  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">WC Draft League</h1>
        {next && (
          <p className="text-muted">
            {next.text}{" "}
            {next.at && (
              <>
                The draft is planned for <LocalTime iso={next.at} />.{" "}
              </>
            )}
            <Link href={next.href} className="text-accent underline">
              {next.label}
            </Link>
          </p>
        )}
        {signedUp > 0 && (
          <p className="text-muted">
            {signedUp === 1 ? "1 coach has" : `${signedUp} coaches have`} signed up and need
            {signedUp === 1 && "s"} a pool.{" "}
            <Link href="/admin/season" className="text-accent underline">
              Choose their pools
            </Link>
          </p>
        )}
      </header>
      <ul className="grid gap-4 sm:grid-cols-2">
        {site.sections.map((section) => (
          <li key={section.href} className="rounded-lg border border-border bg-surface p-5">
            <h2 className="text-lg font-medium">
              <Link href={section.href} className="hover:text-accent">
                {section.label}
              </Link>
            </h2>
            <p className="mt-1 text-sm text-muted">{section.blurb}</p>
            {section.pages.length > 0 && (
              <ul aria-label={section.label} className="mt-3 space-y-1.5 text-sm">
                {section.pages.map((page) => (
                  <li key={page.href}>
                    <Link href={page.href} className="text-accent hover:underline">
                      {page.label}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
