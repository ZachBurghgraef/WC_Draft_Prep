import type { FormatSpecies, GameFormat, StatId } from "@/lib/format";
import type { TypeChart } from "@/lib/coverage";

export type PlannerSpecies = {
  id: string;
  name: string;
  /** Id of its picture on Showdown. */
  sprite: string;
  types: string[];
  /** What the Species Clause compares: formes of one Pokémon share it. */
  species: string;
  tier: string;
  bst: number;
};

/** Species a coach could draft in this format, sorted by name. */
export function listDraftableSpecies(format: GameFormat): PlannerSpecies[] {
  return format
    .species()
    .filter((s) => !s.isNonstandard && s.tier !== "Illegal")
    .map((s) => ({
      id: s.id,
      name: s.name,
      sprite: s.sprite,
      types: [...s.types],
      species: String(s.num),
      tier: s.tier,
      bst: Object.values(s.baseStats).reduce((a, b) => a + b, 0),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** The picture for a Pokémon as a battle log names it. A forme with no picture of its own here, such
 * as "Gastrodon-East" or "Urshifu-*", gets the one it's a forme of. */
export function spriteFor(format: GameFormat, name: string): string {
  const known = format.species();
  for (let n = name; n; n = n.slice(0, Math.max(n.lastIndexOf("-"), 0))) {
    const found = known.find((s) => s.name === n);
    if (found) return found.sprite;
  }
  return name.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export type BaseStats = Readonly<Record<StatId, number>>;

/** Every species' base stats by id, in the form it fights in. */
export function baseStatsById(format: GameFormat): Record<string, BaseStats> {
  return Object.fromEntries(format.species().map((s) => [s.id, format.battleForm(s).baseStats]));
}

/** Finds species by name, in the order given. */
export function findSpecies(format: GameFormat, names: readonly string[]): FormatSpecies[] {
  return names.map((name) => {
    const species = format.species().find((s) => s.name === name);
    if (!species) throw new Error(`Unknown Pokémon ${name}`);
    return species;
  });
}

/** chart[attacking][defending] = damage multiplier for a single defending type. */
export function typeChart(format: GameFormat): { types: string[]; chart: TypeChart } {
  const formatTypes = format.types();
  const types = formatTypes.map((t) => t.name);
  const chart: TypeChart = {};
  for (const atk of formatTypes) {
    chart[atk.name] = Object.fromEntries(types.map((def) => [def, atk.effectiveness[def] ?? 1]));
  }
  return { types, chart };
}
