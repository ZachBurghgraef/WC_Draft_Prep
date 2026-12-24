import type { FormatSpecies, GameFormat } from "@/lib/format";

/** One Pokémon that has Terastallized. A team can only have one in a Battle. */
export type Tera = { pokemon: string; type: string };

/** The type a Pokémon has Terastallized into, if it is the one that has. */
export function teraOf(tera: Tera | undefined, pokemon: string): string | undefined {
  return tera?.pokemon === pokemon ? tera.type : undefined;
}

/** How a Tera is written in the page's address, such as "Weavile:Ice". */
export function teraParam({ pokemon, type }: Tera): string {
  return `${pokemon}:${type}`;
}

/** Reads a Tera from the page's address. Undefined unless a Pokémon on the Roster could have it. */
export function parseTera(
  format: GameFormat,
  roster: readonly FormatSpecies[],
  param: string | string[] | undefined,
): Tera | undefined {
  if (typeof param !== "string") return undefined;
  // Names such as "Type: Null" have a colon of their own.
  const at = param.lastIndexOf(":");
  const [pokemon, type] = [param.slice(0, at), param.slice(at + 1)];
  const known = roster.some(({ name }) => name === pokemon);
  return known && format.teraTypes(pokemon).includes(type) ? { pokemon, type } : undefined;
}
