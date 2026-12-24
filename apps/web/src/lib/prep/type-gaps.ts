import { damageMultiplier, type TypeChart } from "@/lib/coverage";

export type Defender = { name: string; types: readonly string[] };

/** How a Roster takes one attacking type, by type alone: abilities and items aren't counted. */
export type TypeRow = {
  type: string;
  /** Damage multiplier for each Pokémon, in Roster order. */
  multipliers: number[];
  weak: number;
  /** Resists or is immune. */
  resist: number;
  /** Weak minus resist. */
  gap: number;
};

export type TypeGaps = {
  /** The largest gaps and the most common weaknesses, largest gap first. */
  worst: TypeRow[];
  /** Types somebody is weak to and nobody resists. */
  unresisted: string[];
};

const SHOWN = 3;

export function defensiveChart(
  roster: readonly Defender[],
  types: readonly string[],
  chart: TypeChart,
): TypeRow[] {
  return types.map((type) => {
    const multipliers = roster.map((p) => damageMultiplier(chart, type, p.types));
    const weak = multipliers.filter((m) => m > 1).length;
    const resist = multipliers.filter((m) => m < 1).length;
    return { type, multipliers, weak, resist, gap: weak - resist };
  });
}

/** The few types a Roster handles worst, picked in the three ways the design asks for. */
export function typeGaps(rows: readonly TypeRow[]): TypeGaps {
  const risky = rows.filter((row) => row.weak > 0);
  const byGap = risky.toSorted((a, b) => b.gap - a.gap || b.weak - a.weak);
  const byWeak = risky.toSorted((a, b) => b.weak - a.weak || b.gap - a.gap);
  const picked = new Set([...byGap.slice(0, SHOWN), ...byWeak.slice(0, SHOWN)]);
  return {
    worst: byGap.filter((row) => picked.has(row)),
    unresisted: risky.filter((row) => row.resist === 0).map((row) => row.type),
  };
}
