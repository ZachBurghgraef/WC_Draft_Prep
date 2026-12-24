import type { FormatAttack, FormatMove, FormatSpecies, GameFormat } from "@/lib/format";

export type AttackMove = FormatMove & { attack: FormatAttack };

/** The attacks a species can learn and use whenever it likes, as they are once it Terastallizes. */
export async function dependableAttacks(
  format: GameFormat,
  species: FormatSpecies,
  tera?: string,
): Promise<AttackMove[]> {
  const attacks = format.moves().filter((m): m is AttackMove => m.attack?.dependable ?? false);
  const learns = await Promise.all(attacks.map((m) => format.learns(species.name, m.name)));
  const user = format.battleForm(species, tera);
  return attacks
    .filter((_, i) => learns[i])
    .map((move) => ({
      ...move,
      attack: format.attackOf(move, user, tera) ?? move.attack,
    }));
}

/**
 * For a move that can miss, the strongest attack of the same type that misses less often. Null if
 * the move always hits or nothing of its type is more accurate.
 */
export function saferAttack(
  move: AttackMove,
  attacks: readonly AttackMove[],
  strength: (move: AttackMove) => number,
): AttackMove | null {
  return (
    attacks
      .filter(
        ({ attack: { type, accuracy } }) =>
          type === move.attack.type && accuracy > move.attack.accuracy,
      )
      .toSorted((a, b) => strength(b) - strength(a))[0] ?? null
  );
}
