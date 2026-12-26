/** chart[attacking][defending] = damage multiplier for a single defending type. */
export type TypeChart = Record<string, Record<string, number>>;

/** Damage multiplier of an attacking type against a (possibly dual-typed) defender. */
export function damageMultiplier(
  chart: TypeChart,
  attacking: string,
  defending: readonly string[],
) {
  return defending.reduce((m, def) => m * (chart[attacking]?.[def] ?? 1), 1);
}

export type TypeCounts = { type: string; weak: number; resist: number; immune: number };

/** For each attacking type, how many of a team are weak to it, resist it or are immune. */
export function teamCoverage(
  chart: TypeChart,
  types: readonly string[],
  team: readonly { types: readonly string[] }[],
): TypeCounts[] {
  return types.map((type) => {
    const taken = team.map((mon) => damageMultiplier(chart, type, mon.types));
    return {
      type,
      weak: taken.filter((x) => x > 1).length,
      resist: taken.filter((x) => x > 0 && x < 1).length,
      immune: taken.filter((x) => x === 0).length,
    };
  });
}
