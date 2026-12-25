import type { Metadata } from "next";
import { Suspense } from "react";
import { api, type Slot } from "@/lib/access/api";
import { adminLeagues, requireCoach, sessionToken } from "@/lib/access/session";
import { currentSeason, seasonMons } from "@/lib/season/load";
import { NewSeason } from "./new-season";
import { PointList } from "./point-list";
import { Pools } from "./pools";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Season setup" };

export default function SeasonSetupPage() {
  return (
    <section className="space-y-8">
      <h1 className="text-2xl font-semibold">Season setup</h1>
      <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
        <Setup />
      </Suspense>
    </section>
  );
}

async function Setup() {
  const league = adminLeagues(await requireCoach())[0];
  if (!league) {
    return <p className="text-sm text-muted">Only league admins can see this page.</p>;
  }
  const season = await currentSeason();
  if (!season) {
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
  const [mons, slots] = await Promise.all([
    seasonMons(season),
    api<Slot[]>(`/admin/leagues/${league.league_id}/slots`, { token: await sessionToken() }),
  ]);
  return (
    <>
      <SettingsForm key={`settings-${season.id}`} season={season} />
      <Pools season={season} slots={slots} />
      <PointList key={`points-${season.id}`} season={season} mons={mons} />
      <section className="space-y-3">
        <h2 className="text-lg font-medium">Next season</h2>
        <NewSeason leagueId={league.league_id} replacing={season.name} />
      </section>
    </>
  );
}
