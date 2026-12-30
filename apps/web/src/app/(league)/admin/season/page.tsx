import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { api } from "@/lib/access/api";
import { adminLeagues, requireCoach, sessionToken } from "@/lib/access/session";
import {
  leagueSeason,
  leagueSeasons,
  pastSeason,
  seasonMons,
  seasonTeams,
} from "@/lib/season/load";
import type { SeasonName } from "@/lib/season/types";
import { NewSeason } from "./new-season";
import { PointList } from "./point-list";
import { Pools } from "./pools";
import { Rosters } from "./rosters";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Season setup" };

/** No season: the current one. */
type Search = Promise<{ season?: string }>;

export default function SeasonSetupPage({ searchParams }: { searchParams: Search }) {
  return (
    <section className="space-y-8">
      <h1 className="text-2xl font-semibold">Season setup</h1>
      <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
        <Setup searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function Setup({ searchParams }: { searchParams: Search }) {
  const league = adminLeagues(await requireCoach())[0];
  if (!league) {
    return <p className="text-sm text-muted">Only league admins can see this page.</p>;
  }
  const [current, names] = await Promise.all([
    leagueSeason(league.league_id),
    leagueSeasons(league.league_id),
  ]);
  if (!current) {
    return (
      <div className="space-y-3">
        <p className="max-w-2xl text-sm text-muted">
          There&apos;s no season yet. A new one starts with Smogon&apos;s Gen 9 draft rules and one
          pool of everyone who has joined; you can change all of it before the draft.
        </p>
        <NewSeason leagueId={league.league_id} replacing={null} />
      </div>
    );
  }
  const asked = Number((await searchParams).season ?? current.id);
  const past = asked !== current.id;
  const season = past ? await pastSeason(league.league_id, asked) : current;
  if (!season) {
    return (
      <>
        <SeasonLinks names={names} shown={null} />
        <p className="text-sm text-muted">This league has no such season.</p>
      </>
    );
  }
  const [mons, teams, slots] = await Promise.all([
    seasonMons(season),
    seasonTeams(season),
    api("GET /admin/leagues/{league_id}/slots", {
      path: { league_id: league.league_id },
      token: await sessionToken(),
    }),
  ]);
  return (
    <>
      <SeasonLinks names={names} shown={season.id} />
      {past && (
        <p className="max-w-2xl text-sm text-muted">
          {season.name} isn&apos;t the current season. Correcting its rules here changes nothing in{" "}
          {current.name}.
        </p>
      )}
      <SettingsForm key={`settings-${season.id}`} season={season} />
      <Rosters season={season} teams={teams} />
      <Pools season={season} slots={slots} past={past} />
      <PointList key={`points-${season.id}`} season={season} mons={mons} />
      {!past && (
        <section className="space-y-3">
          <h2 className="text-lg font-medium">Next season</h2>
          <NewSeason leagueId={league.league_id} replacing={season.name} />
        </section>
      )}
    </>
  );
}

function SeasonLinks({ names, shown }: { names: SeasonName[]; shown: number | null }) {
  if (names.length < 2) return null;
  return (
    <nav aria-label="Seasons" className="flex flex-wrap gap-4 text-sm">
      {names.map(({ id, name }, i) => (
        <Link
          key={id}
          href={i === 0 ? "/admin/season" : `/admin/season?season=${id}`}
          aria-current={id === shown ? "page" : undefined}
          className={id === shown ? "text-accent" : "text-muted hover:text-foreground"}
        >
          {name}
          {i === 0 && " (current)"}
        </Link>
      ))}
    </nav>
  );
}
