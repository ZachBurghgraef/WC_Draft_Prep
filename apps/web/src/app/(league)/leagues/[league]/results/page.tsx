import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NotYet } from "@/components/not-yet";
import { requireCoach } from "@/lib/access/session";
import { getFormat } from "@/lib/format";
import { flipsMatchup } from "@/lib/one-on-one/defense-boosts";
import {
  defenseBoosts,
  leagueSeason,
  seasonMons,
  seasonPokemon,
  seasonSchedule,
} from "@/lib/season/load";
import { coachNames, outcome, signed } from "@/lib/season/schedule";
import {
  allKos,
  bestDefense,
  bestOffense,
  bestSupport,
  coachStats,
  type CoachStats,
} from "@/lib/season/stats";
import type { Season, SeasonPokemon, Week } from "@/lib/season/types";
import { RankingTable, type RankingRow } from "./ranking-table";

export const metadata: Metadata = { title: "Results" };

export default async function ResultsPage({ params }: PageProps<"/leagues/[league]/results">) {
  const { league } = await params;
  const coach = await requireCoach();
  const slot = coach.slots.find((s) => String(s.league_id) === league);
  if (!slot) notFound();
  const season = await leagueSeason(slot.league_id);
  return (
    <section className="space-y-8">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">Results</h1>
        <p className="text-sm text-muted">
          {season && `${season.name}. `}Standings are on the{" "}
          <Link href={`/leagues/${league}`} className="text-accent underline">
            {slot.league_name} page
          </Link>
          .
        </p>
      </header>
      {season && <SeasonResults season={season} />}
      <NotYet title="Find a battle">
        Search the finished matches by coach, Pokémon or week. Until then, open a match above to
        watch it again.
      </NotYet>
    </section>
  );
}

async function SeasonResults({ season }: { season: Season }) {
  const [pokemon, boosts, mons, { weeks, standings }] = await Promise.all([
    seasonPokemon(season),
    defenseBoosts(season),
    seasonMons(season),
    seasonSchedule(season),
  ]);
  const played = weeks.filter((week) => week.matches.some((m) => m.result));
  if (played.length === 0) {
    return (
      <p className="text-sm text-muted">
        The rankings and everyone&apos;s stats start with the season&apos;s first result.
      </p>
    );
  }
  const names = coachNames(season);
  const byId = new Map(mons.map((mon) => [mon.id, mon]));
  const ranked = bestOffense(pokemon);
  const format = getFormat(season.format_id);
  const flips = boosts.filter((boost) => flipsMatchup(format, boost));
  const row = (p: SeasonPokemon, numbers: number[]): RankingRow => ({
    key: `${p.slot_id} ${p.species_id}`,
    name: byId.get(p.species_id)?.name ?? p.species_id,
    sprite: byId.get(p.species_id)?.sprite ?? p.species_id,
    coach: (p.slot_id === null ? null : names.get(p.slot_id)) ?? "A coach who left",
    numbers,
  });
  return (
    <>
      <section className="space-y-3">
        <h2 className="text-lg font-medium">Best offense</h2>
        {ranked.length > 0 ? (
          <>
            <p className="text-sm text-muted">
              KOs minus faints. A KO counts for the Pokémon that caused it, also by poison or
              hazards.
            </p>
            <RankingTable
              label="Best offense"
              columns={[
                { head: "Matches" },
                { head: "KOs" },
                { head: "Faints" },
                { head: "KOs − faints", signed: true },
                { head: "Dealt", percent: true },
                { head: "Took", percent: true },
              ]}
              opensOn={3}
              rows={ranked.map((p) =>
                row(p, [
                  p.battles,
                  allKos(p),
                  p.faints,
                  allKos(p) - p.faints,
                  p.damage_dealt,
                  p.damage_taken,
                ]),
              )}
            />
          </>
        ) : (
          <p className="text-sm text-muted">
            No battle is recorded yet. Forfeits don&apos;t count for a Pokémon.
          </p>
        )}
      </section>
      {ranked.length > 0 && (
        <>
          <section className="space-y-3">
            <h2 className="text-lg font-medium">Best defense</h2>
            <p className="text-sm text-muted">
              Average place is each Pokémon&apos;s place in the three numbers before it, averaged,
              so lower is better. Absorbed is what it took from the opponent&apos;s move as it
              switched in, if it survived. A hit it only survived because of an item, such as Focus
              Sash, counts for half. Healed counts teammates too. Matchups flipped are the times a
              move like Iron Defense won it the 1v1 in front of it, in matches on our own server.
            </p>
            <RankingTable
              label="Best defense"
              columns={[
                { head: "Matches" },
                { head: "Absorbed", percent: true },
                { head: "Healed", percent: true },
                { head: "Matchups flipped" },
                { head: "Average place", lowFirst: true },
              ]}
              opensOn={4}
              rows={bestDefense(pokemon, flips).map((p) =>
                row(p, [p.battles, p.absorbed, p.healed, p.flipped, p.averagePlace]),
              )}
            />
          </section>
          <section className="space-y-3">
            <h2 className="text-lg font-medium">Best support</h2>
            <p className="text-sm text-muted">
              Average place is each Pokémon&apos;s place in the four numbers before it, averaged, so
              lower is better. Turns lost are the ones opponents skipped to its paralysis, sleep or
              freeze.
            </p>
            <RankingTable
              label="Best support"
              columns={[
                { head: "Matches" },
                { head: "Statuses" },
                { head: "Status damage", percent: true },
                { head: "Hazard damage", percent: true },
                { head: "Turns lost" },
                { head: "Average place", lowFirst: true },
              ]}
              opensOn={5}
              rows={bestSupport(pokemon).map((p) =>
                row(p, [
                  p.battles,
                  p.statuses,
                  p.status_damage,
                  p.hazard_damage,
                  p.turns_lost,
                  p.averagePlace,
                ]),
              )}
            />
          </section>
        </>
      )}
      <section className="space-y-3">
        <h2 className="text-lg font-medium">Coaches</h2>
        <CoachTable rows={coachStats(standings, pokemon)} mySlot={season.my_slot_id} />
      </section>
      <section className="space-y-3">
        <h2 className="text-lg font-medium">Matches</h2>
        {played.toReversed().map((week) => (
          <PlayedWeek key={week.number} week={week} leagueId={season.league_id} names={names} />
        ))}
      </section>
    </>
  );
}

const CELL = "py-1.5 pl-4 text-right tabular-nums";
const HEAD = "py-1 pl-4 text-right font-normal";

function CoachTable({ rows, mySlot }: { rows: CoachStats[]; mySlot: number }) {
  return (
    <div className="overflow-x-auto">
      <table aria-label="Coaches" className="w-full text-left text-sm">
        <thead className="text-muted">
          <tr>
            <th scope="col" className="py-1 font-normal">
              Coach
            </th>
            {["Won–lost", "Differential", "KOs", "Faints"].map((head) => (
              <th key={head} scope="col" className={HEAD}>
                {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr
              key={c.slotId}
              className={`border-t border-border ${c.slotId === mySlot ? "font-semibold text-accent" : ""}`}
            >
              <th scope="row" className="py-1.5 [font-weight:inherit]">
                {c.name}
              </th>
              <td className={CELL}>
                {c.wins}–{c.losses}
              </td>
              <td className={CELL}>{signed(c.differential)}</td>
              <td className={CELL}>{c.kos}</td>
              <td className={CELL}>{c.faints}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PlayedWeek({
  week,
  leagueId,
  names,
}: {
  week: Week;
  leagueId: number;
  names: Map<number, string>;
}) {
  const name = (slot: number) => names.get(slot) ?? "A coach who left";
  return (
    <div className="space-y-1 text-sm">
      <h3 className="font-medium">Week {week.number}</h3>
      <ul aria-label={`Week ${week.number} results`} className="space-y-1">
        {week.matches
          .filter((match) => match.result)
          .map((match) => (
            <li key={match.id}>
              <Link
                href={`/leagues/${leagueId}/matches/${match.id}`}
                className="text-accent underline"
              >
                {outcome(match, name)}
              </Link>
            </li>
          ))}
      </ul>
    </div>
  );
}
