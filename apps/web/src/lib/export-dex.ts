import type { GameFormat } from "@/lib/format";

/**
 * The slice of Showdown data the knowledge graph needs, as written to
 * services/api/data/dex.json. Shape is read by `wcd_api.kg.build`.
 */
export function buildDexExport(format: GameFormat) {
  return {
    format: {
      id: format.id,
      name: format.name,
      gameType: format.gameType,
      teamSize: format.teamSize,
    },
    gen: format.gen,
    types: format
      .types()
      .map((t) => ({ id: t.id, name: t.name, effectiveness: { ...t.effectiveness } })),
    species: format
      .species()
      .filter((s) => !s.isNonstandard)
      .map((s) => ({
        id: s.id,
        name: s.name,
        num: s.num,
        types: [...s.types],
        baseStats: { ...s.baseStats },
        abilities: [...s.abilities],
        evos: [...s.evos],
        prevo: s.prevo,
        tier: s.tier,
      })),
  };
}
