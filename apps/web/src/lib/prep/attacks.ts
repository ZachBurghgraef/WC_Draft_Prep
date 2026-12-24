import type { FormatAttack, FormatMove, FormatSpecies, GameFormat } from "@/lib/format";

export type AttackMove = FormatMove & { attack: FormatAttack };

/** The attacks a species can learn and use whenever it likes. */
export async function dependableAttacks(
  format: GameFormat,
  species: FormatSpecies,
): Promise<AttackMove[]> {
  const attacks = format.moves().filter((m): m is AttackMove => m.attack?.dependable ?? false);
  const learns = await Promise.all(attacks.map((m) => format.learns(species.name, m.name)));
  return attacks.filter((_, i) => learns[i]);
}
