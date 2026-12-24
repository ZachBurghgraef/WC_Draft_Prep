import type { FormatSpecies, GameFormat } from "@/lib/format";
import { dependableAttacks } from "./attacks";
import { findPins, type Pin } from "./pins";
import { stabCoverage, type StabCoverage } from "./stab-coverage";

/** What one Pokémon threatens the other Roster with. */
export type Threat = {
  name: string;
  sprite: string;
  /** One for each target, in Roster order. */
  targets: { name: string; sprite: string; pins: Pin[] }[];
  /** Attacks that aren't a Pin on anyone, in name order. */
  pinless: { name: string; type: string }[];
  coverage: StabCoverage;
};

/** What a Roster can do to another, from the moves and abilities its Pokémon could have. */
export function rosterThreats(
  format: GameFormat,
  roster: readonly FormatSpecies[],
  targets: readonly FormatSpecies[],
): Promise<Threat[]> {
  return Promise.all(
    roster.map(async (species) => {
      const attacks = await dependableAttacks(format, species);
      const pinned = targets.map((target) => ({
        name: target.name,
        sprite: target.sprite,
        pins: findPins(format, species, attacks, target),
      }));
      const pinning = new Set(pinned.flatMap(({ pins }) => pins.map((pin) => pin.move)));
      return {
        name: species.name,
        sprite: species.sprite,
        targets: pinned,
        pinless: attacks
          .filter((move) => !pinning.has(move.name))
          .map(({ name, attack }) => ({ name, type: attack.type }))
          .toSorted((a, b) => a.name.localeCompare(b.name)),
        coverage: stabCoverage(format, species, attacks, targets),
      };
    }),
  );
}
