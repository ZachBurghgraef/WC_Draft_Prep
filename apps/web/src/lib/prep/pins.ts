import type { Boosts, Fighter, FormatSpecies, GameFormat, StatId } from "@/lib/format";
import { saferAttack, type AttackMove } from "./attacks";

/**
 * A knockout that one Pokémon's Set forces: its lowest damage takes the target from full health,
 * even at the target's bulkiest.
 */
export type Pin = {
  move: string;
  type: string;
  accuracy: number;
  /** The Set that creates it. The ability is null when any it could have will do. */
  nature: string;
  evs: string;
  item: string | null;
  ability: string | null;
  /** The boost it needs first, if it was worked out with one. */
  boost: { stat: StatId; stages: number } | null;
  /** Damage in percent of the target's health, rounded down. */
  low: number;
  high: number;
  /** What the target can still survive with, besides a Focus Sash or Terastallizing. */
  brokenBy: string[];
  /** If the move can miss, what the strongest more accurate move of its type does instead. */
  safer: SaferHit | null;
};

/** It uses the same kind of item as the Pin, against the same target. It may not knock out. */
export type SaferHit = { move: string; accuracy: number; low: number; high: number };

/** Stands for any item that doesn't change the damage, on either side. */
const ORDINARY_ITEM = "Leftovers";

/** Abilities that keep a Pokémon at full health from fainting to one hit. */
const SAVES_FROM_ONE_HIT = ["Sturdy", "Disguise"];

const BUILDS = {
  atk: { nature: "Adamant", evs: "252 Atk", choice: "Choice Band" },
  spa: { nature: "Modest", evs: "252 SpA", choice: "Choice Specs" },
  def: { nature: "Impish", evs: "252 Def", choice: null },
  spd: { nature: "Careful", evs: "252 SpD", choice: null },
} as const;

/** The type each side of a hit has Terastallized into, if it has. */
export type HitTera = { attacker?: string; target?: string };

/**
 * Every move that is a Pin on the target. Sure hits come first, then the items easiest to spare,
 * then the Pins with the fewest ways out.
 */
export function findPins(
  format: GameFormat,
  attacker: FormatSpecies,
  attacks: readonly AttackMove[],
  target: FormatSpecies,
  tera: HitTera = {},
): Pin[] {
  const from = format.battleForm(attacker, tera.attacker);
  const to = format.battleForm(target, tera.target);
  return easiestFirst(
    attacks.flatMap((move) => pinWith(format, from, move, attacks, to, tera) ?? []),
  );
}

/**
 * The Pins once the attacker has boosted. Attacks with a stat the boosts don't raise keep the Pins
 * they had `unboosted`.
 */
export function boostedPins(
  format: GameFormat,
  attacker: FormatSpecies,
  attacks: readonly AttackMove[],
  target: FormatSpecies,
  tera: HitTera,
  boosts: Boosts,
  unboosted: readonly Pin[],
): Pin[] {
  const from = format.battleForm(attacker, tera.attacker);
  const to = format.battleForm(target, tera.target);
  const raised = attacks.filter(({ attack }) => boosts[attack.attackStat]);
  return easiestFirst([
    ...unboosted.filter((pin) => !raised.some(({ name }) => name === pin.move)),
    ...raised.flatMap((move) => pinWith(format, from, move, attacks, to, tera, boosts) ?? []),
  ]);
}

function easiestFirst(pins: readonly Pin[]): Pin[] {
  const itemCost = (pin: Pin) =>
    pin.item?.startsWith("Choice ") ? 2 : pin.item === "Life Orb" ? 1 : 0;
  return pins.toSorted(
    (a, b) =>
      b.accuracy - a.accuracy ||
      itemCost(a) - itemCost(b) ||
      a.brokenBy.length - b.brokenBy.length ||
      b.low - a.low,
  );
}

function pinWith(
  format: GameFormat,
  attacker: FormatSpecies,
  move: AttackMove,
  attacks: readonly AttackMove[],
  target: FormatSpecies,
  tera: HitTera,
  boosts: Boosts = {},
): Pin | null {
  const { attackStat, defenseStat, type, accuracy } = move.attack;
  const build = buildFor(attackStat);
  if (!build) return null;
  const stages = boosts[attackStat] ?? 0;

  const bulkiest = (changes?: Partial<Fighter>) =>
    bulkiestAgainst(defenseStat, target, { tera: tera.target, ...changes });
  const falls = (from: Fighter, to: Fighter) =>
    !SAVES_FROM_ONE_HIT.includes(to.ability ?? "") && format.damage(from, to, move.name).low >= 1;

  const using = (item: string | null, ability?: string): Fighter => ({
    species: attacker.name,
    tera: tera.attacker,
    ability,
    item: item ?? ORDINARY_ITEM,
    nature: build.nature,
    evs: { [attackStat]: 252 },
    boosts: { [attackStat]: stages },
  });
  /** The attacker's abilities that work against at least one ability of the target. */
  const workingWith = (item: string | null) =>
    attacker.abilities.filter((mine) =>
      target.abilities.some((theirs) => falls(using(item, mine), bulkiest({ ability: theirs }))),
    );

  // From the easiest item to spare to the strongest. If the strongest fails, they all do.
  // A Choice item would lock the attacker into the move it boosts with.
  const choice = stages > 0 ? null : build.choice;
  const strongest = attacker.requiredItem ?? choice ?? "Life Orb";
  const items = attacker.requiredItem ? [strongest] : new Set([null, "Life Orb", strongest]);
  if (workingWith(strongest).length === 0) return null;
  for (const item of items) {
    const working = workingWith(item);
    const ability = working[0];
    if (!ability) continue;

    const me = using(item, ability);
    const saving = target.abilities.filter((a) => !falls(me, bulkiest({ ability: a })));
    const usual = target.abilities.find((a) => !saving.includes(a));
    const berry = format.resistBerry(type);
    // A Pokémon that needs its item can't hold another, or lose it to Knock Off.
    const heldItems = target.requiredItem
      ? []
      : [
          ...(berry ? [berry] : []),
          ...(type === "Ground" ? ["Air Balloon"] : []),
          ...(defenseStat === "spd" ? ["Assault Vest"] : []),
          ...(target.evos.length > 0 ? ["Eviolite"] : []),
        ];
    const survivesWith = (changes: Partial<Fighter>) =>
      !falls(me, bulkiest({ ability: usual, ...changes }));
    const brokenBy = [
      ...saving,
      ...heldItems.filter((held) => survivesWith({ item: held })),
      ...(!target.requiredItem && survivesWith({ item: undefined }) ? ["holding no item"] : []),
      ...(survivesWith({ boosts: { [defenseStat]: 1 } })
        ? [`+1 ${defenseStat === "spd" ? "Sp. Def" : "Defense"}`]
        : []),
    ];
    const saferDamage = (other: AttackMove) => {
      const { attackStat: stat, defenseStat: against } = other.attack;
      const its = buildFor(stat);
      if (!its) return { low: 0, high: 0 };
      const same: Fighter = {
        species: attacker.name,
        tera: tera.attacker,
        ability,
        item: (item && item === choice ? its.choice : item) ?? ORDINARY_ITEM,
        nature: its.nature,
        evs: { [stat]: 252 },
        boosts: { [stat]: boosts[stat] ?? 0 },
      };
      return format.damage(
        same,
        bulkiestAgainst(against, target, { ability: usual, tera: tera.target }),
        other.name,
      );
    };
    const safer = saferAttack(move, attacks, (other) => saferDamage(other).low);
    return {
      move: move.name,
      type,
      accuracy,
      nature: build.nature,
      evs: build.evs,
      item,
      ability: working.length < attacker.abilities.length ? ability : null,
      boost: stages > 0 ? { stat: attackStat, stages } : null,
      ...percent(format.damage(me, bulkiest({ ability: usual }), move.name)),
      brokenBy,
      safer: safer && {
        move: safer.name,
        accuracy: safer.attack.accuracy,
        ...percent(saferDamage(safer)),
      },
    };
  }
  return null;
}

/** The Set that hits hardest from a stat. Moves that use Speed or HP to hit aren't built for here. */
function buildFor(stat: StatId) {
  return stat in BUILDS ? BUILDS[stat as keyof typeof BUILDS] : null;
}

function bulkiestAgainst(
  defenseStat: StatId,
  target: FormatSpecies,
  changes: Partial<Fighter> = {},
): Fighter {
  return {
    species: target.name,
    item: target.requiredItem ?? ORDINARY_ITEM,
    nature: defenseStat === "spd" ? "Calm" : "Bold",
    evs: { hp: 252, [defenseStat]: 252 },
    ...changes,
  };
}

function percent({ low, high }: { low: number; high: number }) {
  return { low: Math.floor(low * 100), high: Math.floor(high * 100) };
}
