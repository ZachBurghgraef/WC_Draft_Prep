import type { FormatSpecies, GameFormat } from "@/lib/format";

/** One Pokémon that has Terastallized. */
export type Tera = { pokemon: string; type: string };

/**
 * How many Pokémon each sample team can set up to Terastallize: the default ruleset's two Tera
 * Captains. Only one can in a Battle, but every matchup here is one Pokémon against another, so
 * both can be shown at once.
 */
export const TERAS_PER_TEAM = 2;

/** The type a Pokémon has Terastallized into, if it has. */
export function teraOf(teras: readonly Tera[] = [], pokemon: string): string | undefined {
  return teras.find((tera) => tera.pokemon === pokemon)?.type;
}

/** How a Tera is written in the page's address, such as "Weavile:Ice". */
export function teraParam({ pokemon, type }: Tera): string {
  return `${pokemon}:${type}`;
}

/**
 * Reads a team's Teras from the page's address. Leaves out any that a Pokémon on the Roster
 * couldn't have, and a second one for the same Pokémon.
 */
export function parseTeras(
  format: GameFormat,
  roster: readonly Pick<FormatSpecies, "name">[],
  params: string | string[] = [],
  most = TERAS_PER_TEAM,
): Tera[] {
  const teras: Tera[] = [];
  for (const param of [params].flat()) {
    // Names such as "Type: Null" have a colon of their own.
    const at = param.lastIndexOf(":");
    const [pokemon, type] = [param.slice(0, at), param.slice(at + 1)];
    const known = roster.some(({ name }) => name === pokemon);
    if (known && !teraOf(teras, pokemon) && format.teraTypes(pokemon).includes(type)) {
      teras.push({ pokemon, type });
    }
  }
  return teras.slice(0, most);
}
