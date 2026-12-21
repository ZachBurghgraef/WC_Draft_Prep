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
