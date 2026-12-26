import { damageMultiplier } from "@/lib/coverage";
import { typeChart } from "@/lib/dex";
import type { FormatSpecies, GameFormat } from "@/lib/format";
import { teraOf, type Tera } from "./tera";
import { saferAttack, type AttackMove } from "./attacks";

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
  /** Pokémon that resist the STAB types but are weak to this, whichever ability they have. */
  answers: { name: string; sprite: string }[];
  /** If it can miss, the strongest more accurate move of its type. */
  safer: { name: string; accuracy: number } | null;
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

/**
 * Abilities that don't count here. Tera Shell only works from full health, and counting it would
 * make Terapagos resist every STAB type.
 */
const IGNORED_ABILITIES = ["Tera Shell"];

/** How well a Pokémon's STAB types cover a team, and the moves that fill the gaps. */
export function stabCoverage(
  format: GameFormat,
  attacker: FormatSpecies,
  attacks: readonly AttackMove[],
  team: readonly FormatSpecies[],
  teras: { attacker?: string; team?: readonly Tera[] } = {},
): StabCoverage {
  const { chart } = typeChart(format);
  const { stab } = format.typesWithTera(attacker, teras.attacker);
  const formOf = (target: FormatSpecies) =>
    format.battleForm(target, teraOf(teras.team, target.name));
  const { baseStats } = format.battleForm(attacker, teras.attacker);
  const defending = (target: FormatSpecies) =>
    format.typesWithTera(target, teraOf(teras.team, target.name)).defending;
  /** The least the target can take from the best of these types, whichever ability it has. */
  const taken = (types: readonly string[], target: FormatSpecies) => {
    const best = (change: (type: string, multiplier: number) => number) =>
      Math.max(...types.map((t) => change(t, damageMultiplier(chart, t, defending(target)))));
    const abilities = formOf(target).abilities.filter((a) => !IGNORED_ABILITIES.includes(a));
    return abilities.reduce<{ multiplier: number; ability: string | null }>(
      (least, ability) => {
        const multiplier = best((type, m) => format.withAbility(ability, type, m));
        return multiplier < least.multiplier ? { multiplier, ability } : least;
      },
      { multiplier: best((_, m) => m), ability: null },
    );
  };

  const hits = team.map((target) => ({ target, ...taken(stab, target) }));
  const resisters = hits.filter((hit) => hit.multiplier < 1);

  // Moves that hit two to five times count as their average.
  const strength = ({ attack: { power, hits, attackStat } }: AttackMove) =>
    ((power * (hits[0] + hits[1])) / 2) * baseStats[attackStat];
  // A move whose power depends on the battle can't be ranked.
  const ranked = attacks.filter((move) => move.attack.power > 0);
  const strongest = new Map<string, AttackMove>();
  for (const move of ranked) {
    const { type } = move.attack;
    if (stab.includes(type)) continue;
    const current = strongest.get(type);
    if (!current || strength(move) > strength(current)) strongest.set(type, move);
  }
  return {
    types: stab,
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
      .map((move) => {
        const { type, category, accuracy } = move.attack;
        const safer = saferAttack(move, ranked, strength);
        return {
          name: move.name,
          type,
          category,
          accuracy,
          answers: resisters
            .filter(({ target }) => taken([type], target).multiplier > 1)
            .map(({ target: { name, sprite } }) => ({ name, sprite })),
          safer: safer && { name: safer.name, accuracy: safer.attack.accuracy },
        };
      }),
  };
}
