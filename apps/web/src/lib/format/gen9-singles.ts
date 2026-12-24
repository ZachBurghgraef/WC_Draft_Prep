import "server-only";
import { Dex } from "@pkmn/dex";
import { Generations } from "@pkmn/data";
import type { FormatSpecies, FormatType, GameFormat } from "./types";

/**
 * Gen 9 6v6 singles, backed by Showdown's data (@pkmn/dex). The only format that ships.
 * Data is read lazily and cached, so importing this module is cheap.
 */
export function createGen9Singles(): GameFormat {
  const gen = new Generations(Dex).get(9);
  let species: FormatSpecies[] | undefined;
  let types: FormatType[] | undefined;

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
    move(name) {
      const move = gen.moves.get(name);
      return move && { name: move.name, description: move.shortDesc || move.desc };
    },
    learns(name, move) {
      // Moves from older games don't come along to Scarlet and Violet.
      return gen.learnsets.canLearn(name, move, "Paldea");
    },
    calcStat(stat, base, evs, nature) {
      return gen.stats.calc(stat, base, 31, evs, 100, nature ? gen.natures.get(nature) : undefined);
    },
  };
}
