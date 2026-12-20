import type { GameFormat } from "@/lib/format";
import type { TypeChart } from "@/lib/coverage";

export type PlannerSpecies = {
  id: string;
  name: string;
  types: string[];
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
      types: [...s.types],
      tier: s.tier,
      bst: Object.values(s.baseStats).reduce((a, b) => a + b, 0),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** chart[attacking][defending] = damage multiplier for a single defending type. */
export function typeChart(format: GameFormat): { types: string[]; chart: TypeChart } {
  const formatTypes = format.types();
  const types = formatTypes.map((t) => t.name);
  const chart: TypeChart = {};
  for (const atk of formatTypes) {
    chart[atk.name] = {};
    for (const def of types) chart[atk.name][def] = atk.effectiveness[def] ?? 1;
  }
  return { types, chart };
}
