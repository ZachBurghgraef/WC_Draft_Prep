import type { BattlePokemon, DefenseBoost, PlayedSet, PoolStandings, SeasonPokemon } from "./types";

/** Knockouts a Pokémon caused, whether by a move or by something it left behind. */
export const allKos = (p: { kos: number; indirect_kos: number }): number => p.kos + p.indirect_kos;

type Deeds = Pick<
  BattlePokemon,
  "kos" | "indirect_kos" | "fainted" | "damage_dealt" | "damage_taken" | "switches_in"
>;

/** One side of a Battle, by what each Pokémon did. */
export function mostKosFirst<P extends Deeds>(pokemon: readonly P[]): P[] {
  return pokemon.toSorted((a, b) => allKos(b) - allKos(a) || b.damage_dealt - a.damage_dealt);
}

/** "2 KOs (1 indirect) · dealt 180% · took 100% · fainted" */
export function whatItDid(pokemon: Deeds): string {
  if (!pokemon.switches_in) return "never came in";
  const kos = allKos(pokemon);
  return [
    `${kos} KO${kos === 1 ? "" : "s"}${pokemon.indirect_kos ? ` (${pokemon.indirect_kos} indirect)` : ""}`,
    `dealt ${pokemon.damage_dealt}%`,
    `took ${pokemon.damage_taken}%`,
    ...(pokemon.fainted ? ["fainted"] : []),
  ].join(" · ");
}

/** Best offense first: KOs minus faints, as the League's sheets rank it, then most KOs. */
export function bestOffense(pokemon: readonly SeasonPokemon[]): SeasonPokemon[] {
  return pokemon.toSorted(
    (a, b) =>
      allKos(b) - b.faints - (allKos(a) - a.faints) ||
      allKos(b) - allKos(a) ||
      a.species_id.localeCompare(b.species_id),
  );
}

export type Placed<P> = P & { averagePlace: number };

/** Best first, by average place over each number on its own, because they're never added together.
 * Level Pokémon share the better place. Leaves out Pokémon with none of it. */
function byAveragePlace<Stat extends string, P extends SeasonPokemon & Record<Stat, number>>(
  pokemon: readonly P[],
  stats: readonly Stat[],
): Placed<P>[] {
  const some = pokemon.filter((p) => stats.some((stat) => p[stat] > 0));
  const place = (p: P, stat: Stat) => 1 + some.filter((other) => other[stat] > p[stat]).length;
  return some
    .map((p) => ({
      ...p,
      averagePlace: stats.reduce((sum, stat) => sum + place(p, stat), 0) / stats.length,
    }))
    .toSorted(
      (a, b) => a.averagePlace - b.averagePlace || a.species_id.localeCompare(b.species_id),
    );
}

/** What a hit counts for when only an item, such as Focus Sash, kept the Pokémon standing. */
const SAVED_BY_ITEM = 0.5;

export type Defender = SeasonPokemon & { flipped: number };

/** `absorbed` comes back with item saves already counted for less.
 * `flips` are the moves like Iron Defense that won their user the 1v1 in front of it. */
export function bestDefense(
  pokemon: readonly SeasonPokemon[],
  flips: readonly Pick<DefenseBoost, "slot_id" | "species_id">[],
): Placed<Defender>[] {
  const defenders = pokemon.map((p) => ({
    ...p,
    // The API is deployed by hand, so the site can be live before it sends this.
    absorbed: Math.round(
      p.absorbed - (1 - SAVED_BY_ITEM) * ((p.saved_by_item as number | undefined) ?? 0),
    ),
    flipped: flips.filter((f) => f.slot_id === p.slot_id && f.species_id === p.species_id).length,
  }));
  return byAveragePlace(defenders, ["absorbed", "healed", "flipped"]);
}

export function bestSupport(pokemon: readonly SeasonPokemon[]): Placed<SeasonPokemon>[] {
  return byAveragePlace(pokemon, ["statuses", "status_damage", "hazard_damage", "turns_lost"]);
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
