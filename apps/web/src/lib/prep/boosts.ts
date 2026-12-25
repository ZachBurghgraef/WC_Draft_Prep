import type { FormatSpecies, GameFormat, StatId } from "@/lib/format";
import type { AttackMove } from "./attacks";

/** How far the page can boost a Pokémon's attacking stats before it attacks. */
export type BoostStages = 1 | 2;

/** Reads the boost from the page's address. Anything else means no boost. */
export function parseBoost(param: string | string[] | undefined): BoostStages | null {
  if (param === "1") return 1;
  return param === "2" ? 2 : null;
}

/** The moves a Pokémon can raise one stat with, most stages first. Empty if it has none. */
export type Setup = {
  stat: StatId;
  moves: { name: string; type: string; description: string; stages: number }[];
};

/** How a Pokémon can raise each stat its attacks use. */
export async function setups(
  format: GameFormat,
  species: FormatSpecies,
  attacks: readonly AttackMove[],
  tera?: string,
): Promise<Setup[]> {
  const boosting = format
    .moves()
    .map((move) => ({ move, boosts: format.selfBoosts(move, species, tera) }));
  const stats = (["atk", "spa", "def"] as const).filter((stat) =>
    attacks.some(({ attack }) => attack.attackStat === stat),
  );
  return Promise.all(
    stats.map(async (stat) => {
      const ways = boosting.flatMap(({ move, boosts }) => {
        const stages = boosts[stat] ?? 0;
        return stages > 0 ? [{ ...move, stages }] : [];
      });
      const learns = await Promise.all(ways.map(({ name }) => format.learns(species.name, name)));
      return {
        stat,
        moves: ways
          .filter((_, i) => learns[i])
          .map(({ name, type, description, stages }) => ({ name, type, description, stages }))
          .toSorted((a, b) => b.stages - a.stages || a.name.localeCompare(b.name)),
      };
    }),
  );
}
