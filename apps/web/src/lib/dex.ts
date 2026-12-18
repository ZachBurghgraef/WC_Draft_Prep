import "server-only";
import { Dex } from "@pkmn/dex";
import { Generations } from "@pkmn/data";

/** Current generation, read from Showdown's data package (@pkmn/dex). */
export const gen = new Generations(Dex).get(9);

export type PlannerSpecies = {
  id: string;
  name: string;
  types: string[];
  tier: string;
  bst: number;
};

export function listDraftableSpecies(): PlannerSpecies[] {
  return Array.from(gen.species)
    .filter((s) => !s.isNonstandard && s.tier !== "Illegal")
    .map((s) => ({
      id: s.id,
      name: s.name,
      types: [...s.types],
      tier: s.tier,
      bst: Object.values(s.baseStats).reduce((a, b) => a + b, 0),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** chart[attacking][defending] = damage multiplier for a single defending type. */
export function typeChart(): { types: string[]; chart: Record<string, Record<string, number>> } {
  const types = Array.from(gen.types).map((t) => t.name).filter((t) => t !== "Stellar");
  const chart: Record<string, Record<string, number>> = {};
  for (const atk of types) {
    chart[atk] = {};
    for (const def of types) chart[atk][def] = gen.types.get(atk)!.effectiveness[def as never] ?? 1;
  }
  return { types, chart };
}
