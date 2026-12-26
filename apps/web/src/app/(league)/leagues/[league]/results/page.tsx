import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NotYet } from "@/components/not-yet";
import { Sprite } from "@/components/sprite";
import { requireCoach } from "@/lib/access/session";
import { leagueSeason, seasonMons, seasonPokemon, seasonSchedule } from "@/lib/season/load";
import { coachNames, outcome, signed } from "@/lib/season/schedule";
import { allKos, bestOffense, coachStats, type CoachStats } from "@/lib/season/stats";
import type { DraftMon, Season, SeasonPokemon, Week } from "@/lib/season/types";

export const metadata: Metadata = { title: "Results" };

const SHOWN = 10;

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
  const [pokemon, mons, { weeks, standings }] = await Promise.all([
    seasonPokemon(season),
    seasonMons(season),
    seasonSchedule(season),
  ]);
  const played = weeks.filter((week) => week.matches.some((m) => m.result));
  if (played.length === 0) {
    return (
      <p className="text-sm text-muted">
        Best offense and everyone&apos;s stats start with the season&apos;s first result.
      </p>
    );
  }
  const names = coachNames(season);
  const byId = new Map(mons.map((mon) => [mon.id, mon]));
  const ranked = bestOffense(pokemon);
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
            <PokemonTable
              label="Best offense"
              rows={ranked.slice(0, SHOWN)}
              byId={byId}
              names={names}
            />
            {ranked.length > SHOWN && (
              <details className="space-y-3 text-sm">
                <summary className="cursor-pointer">
                  The other {ranked.length - SHOWN} Pokémon
                </summary>
                <PokemonTable
                  label="Other Pokémon"
                  rows={ranked.slice(SHOWN)}
                  byId={byId}
                  names={names}
                />
              </details>
            )}
          </>
        ) : (
          <p className="text-sm text-muted">
            No battle is recorded yet. Forfeits don&apos;t count for a Pokémon.
          </p>
        )}
      </section>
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

function PokemonTable({
  label,
  rows,
  byId,
  names,
}: {
  label: string;
  rows: SeasonPokemon[];
  byId: Map<string, DraftMon>;
  names: Map<number, string>;
}) {
  return (
    <div className="overflow-x-auto">
      <table aria-label={label} className="w-full text-left text-sm">
        <thead className="text-muted">
          <tr>
            <th scope="col" className="py-1 font-normal">
              Pokémon
            </th>
            <th scope="col" className="py-1 pl-4 font-normal">
              Coach
            </th>
            {["Matches", "KOs", "Faints", "KOs − faints", "Dealt", "Took"].map((head) => (
              <th key={head} scope="col" className={HEAD}>
                {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => (
            <tr key={`${p.slot_id} ${p.species_id}`} className="border-t border-border">
              <th scope="row" className="flex items-center gap-2 py-1 font-medium">
                <Sprite id={byId.get(p.species_id)?.sprite ?? p.species_id} size={34} />
                {byId.get(p.species_id)?.name ?? p.species_id}
              </th>
              <td className="py-1.5 pl-4">
                {(p.slot_id !== null && names.get(p.slot_id)) || "A coach who left"}
              </td>
              <td className={CELL}>{p.battles}</td>
              <td className={CELL}>{allKos(p)}</td>
              <td className={CELL}>{p.faints}</td>
              <td className={CELL}>{signed(allKos(p) - p.faints)}</td>
              <td className={CELL}>{p.damage_dealt}%</td>
              <td className={CELL}>{p.damage_taken}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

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
