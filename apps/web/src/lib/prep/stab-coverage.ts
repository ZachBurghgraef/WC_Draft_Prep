import { damageMultiplier } from "@/lib/coverage";
import { typeChart } from "@/lib/dex";
import type { FormatSpecies, GameFormat } from "@/lib/format";
import type { AttackMove } from "./attacks";

export type Resister = {
  name: string;
  sprite: string;
  /** The better STAB type's multiplier against it. */
  multiplier: number;
  /** The ability it needs to resist, or null if its types are enough. */
  ability: string | null;
};

export type OtherMove = {
  name: string;
  type: string;
  category: "Physical" | "Special";
  accuracy: number;
  /** Pokémon that resist the STAB types but take at least normal damage from this. */
  answers: string[];
};

export type StabCoverage = {
  types: readonly string[];
  /** How many opposing Pokémon take at least normal damage from the better STAB type. */
  neutral: number;
  superEffective: number;
  resisters: Resister[];
  /** The hardest hitting move of each other type, strongest first. */
  others: OtherMove[];
};

/** How well a Pokémon's STAB types cover a team, and the moves that fill the gaps. */
export function stabCoverage(
  format: GameFormat,
  attacker: FormatSpecies,
  attacks: readonly AttackMove[],
  team: readonly FormatSpecies[],
): StabCoverage {
  const { chart } = typeChart(format);
  /** The least the target can take from the best of these types, whichever ability it has. */
  const taken = (types: readonly string[], target: FormatSpecies) => {
    const best = (change: (type: string, multiplier: number) => number) =>
      Math.max(...types.map((t) => change(t, damageMultiplier(chart, t, target.types))));
    return target.abilities.reduce<{ multiplier: number; ability: string | null }>(
      (least, ability) => {
        const multiplier = best((type, m) => format.withAbility(ability, type, m));
        return multiplier < least.multiplier ? { multiplier, ability } : least;
      },
      { multiplier: best((_, m) => m), ability: null },
    );
  };

  const hits = team.map((target) => ({ target, ...taken(attacker.types, target) }));
  const resisters = hits.filter((hit) => hit.multiplier < 1);

  // Moves that hit two to five times count as their average.
  const strength = ({ attack: { power, hits, attackStat } }: AttackMove) =>
    ((power * (hits[0] + hits[1])) / 2) * attacker.baseStats[attackStat];
  const strongest = new Map<string, AttackMove>();
  for (const move of attacks) {
    const { type, power } = move.attack;
    if (attacker.types.includes(type) || power === 0) continue;
    const current = strongest.get(type);
    if (!current || strength(move) > strength(current)) strongest.set(type, move);
  }
  return {
    types: attacker.types,
    neutral: hits.length - resisters.length,
    superEffective: hits.filter((hit) => hit.multiplier > 1).length,
    resisters: resisters.map(({ target, multiplier, ability }) => ({
      name: target.name,
      sprite: target.sprite,
      multiplier,
      ability,
    })),
    others: [...strongest.values()]
      .toSorted((a, b) => strength(b) - strength(a))
      .map(({ name, attack }) => ({
        name,
        type: attack.type,
        category: attack.category,
        accuracy: attack.accuracy,
        answers: resisters
          .filter(({ target }) => taken([attack.type], target).multiplier >= 1)
          .map(({ target }) => target.name),
      })),
  };
}
