import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PlayThisMatch } from "@/components/battle-server-link";
import { LocalTime } from "@/components/local-time";
import { Sprite } from "@/components/sprite";
import { requireCoach } from "@/lib/access/session";
import { canAnswer } from "@/lib/season/availability";
import { battleStats, savedBattle, seasonMons, seasonOfMatch } from "@/lib/season/load";
import { lastTurn, replayLines } from "@/lib/season/replay";
import { canPostpone, coachNames, isOpen, outcome } from "@/lib/season/schedule";
import { allKos, evText, shown } from "@/lib/season/stats";
import type { BattlePokemon, DraftMon, PlayedSet } from "@/lib/season/types";
import { LateNotice } from "./late-notice";
import { PostponeButton } from "./postpone-button";
import { ReplayForm } from "./replay-form";
import { ReplayPlayer } from "./replay-player";
import { ResultForm } from "./result-form";
import { TimeForm } from "./time-form";

export const metadata: Metadata = { title: "Match" };

/** One Match: how it went, what each Pokémon did, and both Coaches' Sets. */
export default async function MatchPage({
  params,
}: PageProps<"/leagues/[league]/matches/[match]">) {
  const { league, match: matchId } = await params;
  const coach = await requireCoach();
  const slot = coach.slots.find((s) => String(s.league_id) === league);
  const found = slot && (await seasonOfMatch(slot.league_id, matchId));
  if (!found) notFound();
  const { season, weeks } = found;
  const week = weeks.find((w) => w.matches.some((m) => String(m.id) === matchId));
  const match = week?.matches.find((m) => String(m.id) === matchId);
  if (!week || !match) notFound();
  const names = coachNames(season);
  const name = (id: number) => names.get(id) ?? "A coach who left";
  const sides = [match.slot_a_id, match.slot_b_id];
  const [battle, saved, mons] = match.battle_id
    ? await Promise.all([
        battleStats(season.league_id, match.battle_id),
        savedBattle(season.league_id, match.battle_id),
        seasonMons(season),
      ])
    : [null, null, []];
  const replay = saved && replayLines(saved, name);
  const byId = new Map(mons.map((mon) => [mon.id, mon]));
  const open = isOpen(week, match);
  const playing = sides.includes(season.my_slot_id);
  const mayAddReplay = open && (slot.is_admin || (!match.result && playing));
  const later = weeks.some((w) => w.number > week.number);
  return (
    <section className="space-y-8">
      <header className="space-y-1">
        <p className="text-sm">
          <Link href={`/leagues/${league}`} className="text-muted hover:text-foreground">
            ← {slot.league_name}
          </Link>
        </p>
        <h1 className="text-2xl font-semibold">
          {name(match.slot_a_id)} vs {name(match.slot_b_id)}
        </h1>
        <p className="text-sm text-muted">
          {season.name} · Week {week.number} · {outcome(match, name) ?? "Not played yet"}
          {battle && (
            <>
              {" · "}
              <LocalTime iso={battle.played_at} />
            </>
          )}
          {!match.result && match.plays_at && (
            <>
              {" · agreed for "}
              <LocalTime iso={match.plays_at} />
            </>
          )}
          {match.postponements > 0 &&
            ` · postponed ${match.postponements === 1 ? "once" : `${match.postponements} times`}`}
          {battle?.replay_id && (
            <>
              {" · "}
              <a
                href={`https://replay.pokemonshowdown.com/${battle.replay_id}`}
                target="_blank"
                rel="noreferrer"
                className="text-accent underline"
              >
                See it on Showdown
              </a>
            </>
          )}
        </p>
      </header>
      {replay && (
        <ReplayPlayer
          key={match.battle_id}
          id={`battle-${match.battle_id}`}
          log={replay}
          turns={lastTurn(replay)}
        />
      )}
      {battle && (
        <>
          <div className="grid items-start gap-8 lg:grid-cols-2">
            {sides.map((side) => (
              <section key={side} className="space-y-3">
                <h2 className="text-lg font-medium">{name(side)}</h2>
                <ul aria-label={`${name(side)}'s team`} className="space-y-2">
                  {battle.pokemon
                    .filter((p) => p.slot_id === side)
                    .toSorted((a, b) => allKos(b) - allKos(a) || b.damage_dealt - a.damage_dealt)
                    .map((p) => (
                      <PokemonRow key={p.species_id} pokemon={p} mon={byId.get(p.species_id)} />
                    ))}
                </ul>
              </section>
            ))}
          </div>
          <p className="text-sm text-muted">
            Damage is in % of a Pokémon&apos;s full HP. Indirect KOs come from poison, hazards and
            the like.
            {battle.replay_id &&
              " This match was played on the main Showdown site, so only what the battle showed is known."}
          </p>
        </>
      )}
      {!match.result && match.plays_at && match.late && (playing || match.late.length > 0) && (
        <LateNotice
          leagueId={season.league_id}
          seasonId={season.id}
          matchId={match.id}
          late={match.late.map((id) => (id === season.my_slot_id ? "You" : name(id)))}
          mayWarn={playing && !match.late.includes(season.my_slot_id)}
        />
      )}
      {!match.result && open && playing && (
        <section className="space-y-3">
          <h2 className="text-lg font-medium">
            {match.plays_at ? "Change when you play" : "Agree when to play"}
          </h2>
          <p className="max-w-xl text-sm text-muted">
            {match.plays_at
              ? "The agreed time stands until you both agree to something else. If the match isn't played within 5 hours of it, it moves to the next week by itself."
              : "One of you suggests a time and the other agrees. The whole league sees the time once you both have."}
          </p>
          {!match.plays_at && canAnswer(week, new Date()) && (
            <p className="max-w-xl text-sm text-muted">
              Or{" "}
              <Link
                href={`/leagues/${league}/weeks/${week.number}?season=${season.id}`}
                className="text-accent underline"
              >
                say when you&apos;re free
              </Link>{" "}
              by <LocalTime iso={week.deadline} />, and the site picks a time you can both make.
            </p>
          )}
          <TimeForm
            leagueId={season.league_id}
            seasonId={season.id}
            matchId={match.id}
            opponent={name(sides.find((s) => s !== season.my_slot_id) ?? 0)}
            offer={match.offer}
            mine={match.offer?.slot_id === season.my_slot_id}
            mayPostpone={canPostpone(weeks, week, new Date())}
          />
        </section>
      )}
      {!match.result && open && playing && (
        <section className="space-y-3">
          <h2 className="text-lg font-medium">Play it</h2>
          <PlayThisMatch seasonId={season.id} matchId={match.id} />
          <p className="max-w-xl text-sm text-muted">
            It opens our battle server. You both have to press it, so the battle counts for{" "}
            {season.name} week {week.number} and your teams are checked against your {season.name}{" "}
            rosters. Then one of you challenges the other in the format &ldquo;[Gen 9] WC Draft
            Match&rdquo;. The result, stats and both teams&apos; sets show up here when it ends.
          </p>
        </section>
      )}
      {mayAddReplay && (
        <section className="space-y-3">
          <h2 className="text-lg font-medium">Played on the main Showdown site?</h2>
          {match.result && (
            <p className="text-sm text-muted">A replay you add here replaces the result above.</p>
          )}
          <ReplayForm leagueId={season.league_id} seasonId={season.id} matchId={match.id} />
        </section>
      )}
      {slot.is_admin && open && (
        <section className="space-y-3">
          <h2 className="text-lg font-medium">
            {match.result ? "Correct the result" : "Enter the result by hand"}
          </h2>
          <ResultForm
            leagueId={season.league_id}
            seasonId={season.id}
            matchId={match.id}
            players={[
              { slot: match.slot_a_id, name: name(match.slot_a_id) },
              { slot: match.slot_b_id, name: name(match.slot_b_id) },
            ]}
            result={match.result}
            mayForfeit={match.may_forfeit}
          />
          {!match.result && later && (
            <PostponeButton leagueId={season.league_id} seasonId={season.id} matchId={match.id} />
          )}
        </section>
      )}
    </section>
  );
}

function PokemonRow({ pokemon, mon }: { pokemon: BattlePokemon; mon?: DraftMon }) {
  const kos = allKos(pokemon);
  const did = [
    `${kos} KO${kos === 1 ? "" : "s"}${pokemon.indirect_kos ? ` (${pokemon.indirect_kos} indirect)` : ""}`,
    `dealt ${pokemon.damage_dealt}%`,
    `took ${pokemon.damage_taken}%`,
    ...(pokemon.fainted ? ["fainted"] : []),
  ];
  return (
    <li className="flex gap-3 rounded-lg border border-border bg-surface px-3 py-2 text-sm">
      <Sprite id={mon?.sprite ?? pokemon.species_id} size={56} />
      <div className="min-w-0 space-y-1">
        <p>
          <span className="font-medium">{mon?.name ?? pokemon.species_id}</span>{" "}
          <span className="text-muted">
            {pokemon.switches_in ? did.join(" · ") : "never came in"}
          </span>
        </p>
        {pokemon.set ? <ExactSet set={pokemon.set} /> : <ShownSet pokemon={pokemon} />}
      </div>
    </li>
  );
}

function ExactSet({ set }: { set: PlayedSet }) {
  const spread = [evText(set.evs), set.nature && `${set.nature} nature`].filter(Boolean);
  return (
    <>
      <p>
        {[set.item || "No item", set.ability, set.tera_type && `Tera ${set.tera_type}`]
          .filter(Boolean)
          .join(" · ")}
      </p>
      <p>{set.moves.join(", ")}</p>
      {spread.length > 0 && <p className="text-muted">{spread.join(" · ")}</p>}
    </>
  );
}

function ShownSet({ pokemon }: { pokemon: BattlePokemon }) {
  const { moves, item, ability, tera } = shown(pokemon);
  const rest = [item, ability, tera && `Tera ${tera}`].filter(Boolean);
  return (
    <>
      {rest.length > 0 && <p>{rest.join(" · ")}</p>}
      {moves.length > 0 && <p>{moves.join(", ")}</p>}
    </>
  );
}
