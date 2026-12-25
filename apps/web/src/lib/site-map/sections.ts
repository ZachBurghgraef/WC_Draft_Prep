import type { DraftStatus, Season } from "@/lib/season/types";

// The site's layout, from Zach's sketch (.scratch/site-structure/spec.md). The header, the row of
// pages under it and Home are all drawn from this.

export interface SitePage {
  href: string;
  label: string;
}

export interface SiteSection extends SitePage {
  blurb: string;
  pages: SitePage[];
}

export interface SiteContext {
  /** The signed-in Coach's League. undefined: they have no Slot in one. */
  leagueId: number | undefined;
  /** Whether they are in a Pool this Season. Free Agent Trades are only for Coaches in a Draft. */
  inDraft: boolean;
}

export function siteSections({ leagueId, inDraft }: SiteContext): SiteSection[] {
  const league = `/leagues/${leagueId}`;
  return [
    {
      href: "/events",
      label: "Event Board",
      blurb: "What's coming up, starting with the drafts.",
      pages: [
        { href: "/draft", label: "Drafting Time" },
        { href: "/draft/room", label: "Draft Board" },
      ],
    },
    {
      href: "/leagues",
      label: "Leagues",
      blurb: "Your league from sign-up to final results.",
      pages:
        leagueId === undefined
          ? []
          : [
              { href: `${league}/sign-up`, label: "Sign up for a draft" },
              { href: "/planner", label: "Draft planner" },
              { href: league, label: "Teams, schedule and standings" },
              { href: "/prep", label: "Prep sheet" },
              ...(inDraft ? [{ href: `${league}/trade`, label: "Free agent trades" }] : []),
              { href: "/battle", label: "Battle server" },
              { href: `${league}/results`, label: "Results" },
            ],
    },
    {
      href: "/practice",
      label: "Practice",
      blurb: "Battles against the computer that don't count. Still to come.",
      pages: [],
    },
    {
      href: "/learn",
      label: "Learn",
      blurb: "Short battles that show a mistake, then the better play.",
      pages: [{ href: "/graph", label: "Knowledge graph" }],
    },
  ];
}

/** The section and page a path belongs to. The longest match wins, so /draft/room isn't /draft. */
export function whereIs(
  sections: SiteSection[],
  path: string,
): { section: SiteSection; page: SitePage } | null {
  let best: { section: SiteSection; page: SitePage } | null = null;
  for (const section of sections) {
    for (const page of [section, ...section.pages]) {
      const inside = path === page.href || path.startsWith(`${page.href}/`);
      if (inside && page.href.length > (best?.page.href.length ?? 0)) best = { section, page };
    }
  }
  return best;
}

export interface NextStep extends SitePage {
  text: string;
  /** When it happens, if that's set. */
  at: string | null;
}

/** The one line on Home that says what the Coach can do next. */
export function nextStep(season: Season | null): NextStep | null {
  if (!season) return null;
  const pool = season.pools.find((p) => p.id === season.my_pool_id);
  if (!pool) {
    const asked = season.join_requests.find((r) => r.slot_id === season.my_slot_id);
    const wanted = season.pools.find((p) => p.id === asked?.pool_id);
    return {
      text: wanted
        ? `You asked to join ${wanted.name}. An admin has to approve it.`
        : "You aren't in a draft yet.",
      at: null,
      href: `/leagues/${season.league_id}/sign-up`,
      label: wanted ? "See your request" : "Sign up for a draft",
    };
  }
  const steps: Record<DraftStatus, NextStep> = {
    waiting: {
      text: `${pool.name} hasn't drafted yet.`,
      at: pool.draft_at,
      href: "/planner",
      label: "Plan your draft",
    },
    live: {
      text: `${pool.name} is drafting now.`,
      at: null,
      href: "/draft/room",
      label: "Go to the Draft Board",
    },
    paused: {
      text: `${pool.name}'s draft is paused.`,
      at: null,
      href: "/draft/room",
      label: "Go to the Draft Board",
    },
    done: {
      text: `${pool.name} has finished drafting.`,
      at: null,
      href: "/prep",
      label: "Open the prep sheet",
    },
  };
  return steps[pool.draft_status];
}
