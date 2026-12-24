import { damageMultiplier } from "@/lib/coverage";
import { typeChart } from "@/lib/dex";
import type { FormatSpecies, GameFormat } from "@/lib/format";

/** The attacking types in the order the games list them. */
const TYPE_ORDER = [
  "Normal",
  "Fire",
  "Water",
  "Electric",
  "Grass",
  "Ice",
  "Fighting",
  "Poison",
  "Ground",
  "Flying",
  "Psychic",
  "Bug",
  "Rock",
  "Ghost",
  "Dragon",
  "Dark",
  "Steel",
  "Fairy",
];

export type TypeCell = {
  multiplier: number;
  /** The ability that brings the multiplier down, if one does. */
  ability: string | null;
};

/**
 * How a Roster takes one attacking type. Each Pokémon counts with the ability it could have that
 * takes the type best, as Draft Lab does. Items aren't counted.
 */
export type TypeRow = {
  type: string;
  /** One for each Pokémon, in Roster order. */
  cells: TypeCell[];
  weak: number;
  /** Takes less than normal damage, but some. */
  resist: number;
  immune: number;
  /** Weak minus resist and immune. */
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
  format: GameFormat,
  roster: readonly Pick<FormatSpecies, "types" | "abilities">[],
): TypeRow[] {
  const { types, chart } = typeChart(format);
  const place = (type: string) => TYPE_ORDER.indexOf(type);
  return types
    .toSorted((a, b) => place(a) - place(b))
    .map((type) => {
      const cells = roster.map((p) => {
        const byType = damageMultiplier(chart, type, p.types);
        return p.abilities.reduce<TypeCell>(
          (best, ability) => {
            const multiplier = format.withAbility(ability, type, byType);
            return multiplier < best.multiplier ? { multiplier, ability } : best;
          },
          { multiplier: byType, ability: null },
        );
      });
      const count = (test: (m: number) => boolean) =>
        cells.filter((c) => test(c.multiplier)).length;
      const weak = count((m) => m > 1);
      const resist = count((m) => m > 0 && m < 1);
      const immune = count((m) => m === 0);
      return { type, cells, weak, resist, immune, gap: weak - resist - immune };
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
    unresisted: risky.filter((row) => row.resist + row.immune === 0).map((row) => row.type),
  };
}
