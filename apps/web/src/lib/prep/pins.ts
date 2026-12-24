import type { Fighter, FormatSpecies, GameFormat } from "@/lib/format";
import type { AttackMove } from "./attacks";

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
  /** Damage in percent of the target's health, rounded down. */
  low: number;
  high: number;
  /** What the target can still survive with, besides a Focus Sash or Terastallizing. */
  brokenBy: string[];
};

/** Any item the target might hold that doesn't change the damage. */
const ORDINARY_ITEM = "Leftovers";

/** Abilities that keep a Pokémon at full health from fainting to one hit. */
const SAVES_FROM_ONE_HIT = ["Sturdy", "Disguise"];

const BUILDS = {
  atk: { nature: "Adamant", evs: "252 Atk", choice: "Choice Band" },
  spa: { nature: "Modest", evs: "252 SpA", choice: "Choice Specs" },
  def: { nature: "Impish", evs: "252 Def", choice: null },
  spd: { nature: "Careful", evs: "252 SpD", choice: null },
} as const;

/** The Pin one Pokémon has on another, or null. Prefers sure hits, then the item easiest to spare. */
export function findPin(
  format: GameFormat,
  attacker: FormatSpecies,
  attacks: readonly AttackMove[],
  target: FormatSpecies,
): Pin | null {
  const pins = attacks.flatMap((move) => pinWith(format, attacker, move, target) ?? []);
  const itemCost = (pin: Pin) => (pin.item === null ? 0 : pin.item === "Life Orb" ? 1 : 2);
  return (
    pins.toSorted(
      (a, b) =>
        b.accuracy - a.accuracy ||
        itemCost(a) - itemCost(b) ||
        a.brokenBy.length - b.brokenBy.length ||
        b.low - a.low,
    )[0] ?? null
  );
}

function pinWith(
  format: GameFormat,
  attacker: FormatSpecies,
  move: AttackMove,
  target: FormatSpecies,
): Pin | null {
  const { attackStat, defenseStat, type, accuracy } = move.attack;
  // Moves that use Speed or HP to hit aren't built for here.
  if (!(attackStat in BUILDS)) return null;
  const build = BUILDS[attackStat as keyof typeof BUILDS];

  const bulkiest = (changes: Partial<Fighter> = {}): Fighter => ({
    species: target.name,
    item: ORDINARY_ITEM,
    nature: defenseStat === "spd" ? "Calm" : "Bold",
    evs: { hp: 252, [defenseStat]: 252 },
    ...changes,
  });
  const falls = (from: Fighter, to: Fighter) =>
    !SAVES_FROM_ONE_HIT.includes(to.ability ?? "") && format.damage(from, to, move.name).low >= 1;

  const items = [null, "Life Orb", build.choice].filter((item, i) => i === 0 || item !== null);
  for (const item of items) {
    const using = (ability: string): Fighter => ({
      species: attacker.name,
      ability,
      item: item ?? undefined,
      nature: build.nature,
      evs: { [attackStat]: 252 },
    });
    // The attacker's abilities that work against at least one ability of the target.
    const working = attacker.abilities.filter((mine) =>
      target.abilities.some((theirs) => falls(using(mine), bulkiest({ ability: theirs }))),
    );
    const ability = working[0];
    if (!ability) continue;

    const me = using(ability);
    const saving = target.abilities.filter((a) => !falls(me, bulkiest({ ability: a })));
    const usual = target.abilities.find((a) => !saving.includes(a));
    const berry = format.resistBerry(type);
    const heldItems = [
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
      ...(survivesWith({ item: undefined }) ? ["holding no item"] : []),
      ...(survivesWith({ boosts: { [defenseStat]: 1 } })
        ? [`+1 ${defenseStat === "spd" ? "Sp. Def" : "Defense"}`]
        : []),
    ];
    const { low, high } = format.damage(me, bulkiest({ ability: usual }), move.name);
    return {
      move: move.name,
      type,
      accuracy,
      nature: build.nature,
      evs: build.evs,
      item,
      ability: working.length < attacker.abilities.length ? ability : null,
      low: Math.floor(low * 100),
      high: Math.floor(high * 100),
      brokenBy,
    };
  }
  return null;
}
