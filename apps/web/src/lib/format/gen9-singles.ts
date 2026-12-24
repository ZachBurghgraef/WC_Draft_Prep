import "server-only";
import { Dex, toID } from "@pkmn/dex";
import { Generations, type Move } from "@pkmn/data";
import type { FormatMove, FormatSpecies, FormatType, GameFormat, MoveTrait } from "./types";

/**
 * Abilities that change what an attacking type does to their Pokémon. Showdown keeps these as
 * code, not data, so they are listed here.
 */
const TYPE_ABILITIES: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  "Dry Skin": { Water: 0 },
  "Earth Eater": { Ground: 0 },
  "Flash Fire": { Fire: 0 },
  Heatproof: { Fire: 0.5 },
  Levitate: { Ground: 0 },
  "Lightning Rod": { Electric: 0 },
  "Motor Drive": { Electric: 0 },
  "Purifying Salt": { Ghost: 0.5 },
  "Sap Sipper": { Grass: 0 },
  "Storm Drain": { Water: 0 },
  "Thick Fat": { Fire: 0.5, Ice: 0.5 },
  "Volt Absorb": { Electric: 0 },
  "Water Absorb": { Water: 0 },
  "Water Bubble": { Fire: 0.5 },
  "Well-Baked Body": { Fire: 0 },
};

/** Abilities that take a quarter off super effective hits. */
const SOFTENING_ABILITIES = ["Filter", "Prism Armor", "Solid Rock"];

function moveTraits(move: Move): MoveTrait[] {
  const attack = move.category !== "Status";
  // Typed as always there, but moves without extra effects have none.
  const effects = (move as Partial<Move>).secondaries ?? [];
  const always = effects.filter((e) => (e.chance ?? 100) === 100);
  const ownBoosts = [
    move.self?.boosts,
    move.selfBoost?.boosts,
    ...effects.filter((e) => (e.chance ?? 100) >= 50).map((e) => e.self?.boosts),
  ];
  const lowers = (stat: "atk" | "spa" | "spe") => always.some((e) => (e.boosts?.[stat] ?? 0) < 0);
  const traits: Record<MoveTrait, boolean> = {
    priority: attack && move.priority > 0,
    boosting: attack && ownBoosts.some((b) => Object.values(b ?? {}).some((n) => n > 0)),
    weakening: attack && (lowers("atk") || lowers("spa")),
    slowing: lowers("spe") || (move.target !== "self" && (move.boosts?.spe ?? 0) < 0),
  };
  return (Object.keys(traits) as MoveTrait[]).filter((trait) => traits[trait]);
}

function toFormatMove(move: Move): FormatMove {
  return {
    name: move.name,
    description: move.shortDesc || move.desc,
    traits: moveTraits(move),
  };
}

/**
 * Gen 9 6v6 singles, backed by Showdown's data (@pkmn/dex). The only format that ships.
 * Data is read lazily and cached, so importing this module is cheap.
 */
export function createGen9Singles(): GameFormat {
  const gen = new Generations(Dex).get(9);
  let species: FormatSpecies[] | undefined;
  let types: FormatType[] | undefined;
  let moves: FormatMove[] | undefined;

  return {
    id: "gen9-singles-6v6",
    name: "[Gen 9] 6v6 Singles",
    gen: 9,
    gameType: "singles",
    teamSize: 6,
    species() {
      species ??= Array.from(gen.species).map((s) => ({
        id: s.id,
        name: s.name,
        num: s.num,
        sprite: toID(s.baseSpecies) + (s.forme && `-${toID(s.forme)}`),
        types: [...s.types],
        baseStats: { ...s.baseStats },
        abilities: Object.values(s.abilities).filter((a): a is string => Boolean(a)),
        evos: s.evos ?? [],
        prevo: s.prevo || null,
        tier: s.tier,
        isNonstandard: s.isNonstandard ?? null,
      }));
      return species;
    },
    types() {
      // "Stellar" is a Tera-only type with no defensive matchups.
      types ??= Array.from(gen.types)
        .filter((t) => t.name !== "Stellar")
        .map((t) => ({ id: t.id, name: t.name, effectiveness: { ...t.effectiveness } }));
      return types;
    },
    moves() {
      moves ??= Array.from(gen.moves).map(toFormatMove);
      return moves;
    },
    move(name) {
      const move = gen.moves.get(name);
      return move && toFormatMove(move);
    },
    learns(name, move) {
      // Moves from older games don't come along to Scarlet and Violet.
      return gen.learnsets.canLearn(name, move, "Paldea");
    },
    withAbility(ability, attackingType, multiplier) {
      if (multiplier > 1 && SOFTENING_ABILITIES.includes(ability)) return multiplier * 0.75;
      return multiplier * (TYPE_ABILITIES[ability]?.[attackingType] ?? 1);
    },
    calcStat(stat, base, evs, nature) {
      return gen.stats.calc(stat, base, 31, evs, 100, nature ? gen.natures.get(nature) : undefined);
    },
  };
}
