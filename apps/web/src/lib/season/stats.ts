import type { BattlePokemon, PlayedSet, PoolStandings, SeasonPokemon } from "./types";

/** Knockouts a Pokémon caused, whether by a move or by something it left behind. */
export const allKos = (p: { kos: number; indirect_kos: number }): number => p.kos + p.indirect_kos;

/** Best offense first: KOs minus faints, as the League's sheets rank it, then most KOs. How to
 * measure the best defense is still open (docs/research-questions.md). */
export function bestOffense(pokemon: readonly SeasonPokemon[]): SeasonPokemon[] {
  return pokemon.toSorted(
    (a, b) =>
      allKos(b) - b.faints - (allKos(a) - a.faints) ||
      allKos(b) - allKos(a) ||
      a.species_id.localeCompare(b.species_id),
  );
}

export interface CoachStats {
  slotId: number;
  name: string;
  wins: number;
  losses: number;
  differential: number;
  kos: number;
  faints: number;
}

/** Every Coach's record with what their Pokémon did, best record first across all Pools. */
export function coachStats(
  tables: readonly PoolStandings[],
  pokemon: readonly SeasonPokemon[],
): CoachStats[] {
  return tables
    .flatMap((table) => table.rows)
    .map(({ slot_id, name, wins, losses, differential }) => {
      const theirs = pokemon.filter((p) => p.slot_id === slot_id);
      return {
        slotId: slot_id,
        name,
        wins,
        losses,
        differential,
        kos: theirs.reduce((sum, p) => sum + allKos(p), 0),
        faints: theirs.reduce((sum, p) => sum + p.faints, 0),
      };
    })
    .toSorted((a, b) => b.wins - a.wins || b.differential - a.differential || b.kos - a.kos);
}

const EV_NAMES = [
  ["hp", "HP"],
  ["atk", "Atk"],
  ["def", "Def"],
  ["spa", "SpA"],
  ["spd", "SpD"],
  ["spe", "Spe"],
] as const;

/** "252 Atk / 4 Def / 252 Spe" */
export function evText(evs: PlayedSet["evs"]): string {
  return EV_NAMES.flatMap(([id, name]) => (evs[id] ? [`${evs[id]} ${name}`] : [])).join(" / ");
}

/** What a replay showed of a Pokémon, for a Match with no exact Sets. */
export function shown(pokemon: BattlePokemon): {
  moves: string[];
  item?: string;
  ability?: string;
  tera?: string;
} {
  const of = (kind: string) =>
    Object.keys(pokemon.revealed)
      .filter((what) => what.startsWith(`${kind}: `))
      .map((what) => what.slice(kind.length + 2));
  return {
    moves: of("move"),
    item: of("item")[0],
    ability: of("ability")[0],
    tera: of("tera")[0],
  };
}

/** The id in a replay link from the main Showdown site, or in the id itself. null: it's neither. */
export function replayId(text: string): string | null {
  const id = text
    .trim()
    .replace(/^(https?:\/\/)?replay\.pokemonshowdown\.com\//i, "")
    .replace(/[?#].*$/, "")
    .replace(/\.(json|log|html)$/, "")
    .toLowerCase();
  return /^[a-z0-9]+(-[a-z0-9]+)+$/.test(id) ? id : null;
}
