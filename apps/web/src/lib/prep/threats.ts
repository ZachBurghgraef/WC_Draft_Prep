import type { FormatSpecies, GameFormat } from "@/lib/format";
import { dependableAttacks } from "./attacks";
import { findPin, type Pin } from "./pins";
import { stabCoverage, type StabCoverage } from "./stab-coverage";

/** What one Pokémon threatens the other Roster with. */
export type Threat = {
  name: string;
  sprite: string;
  /** One for each target, in Roster order. */
  pins: { target: string; sprite: string; pin: Pin | null }[];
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
      return {
        name: species.name,
        sprite: species.sprite,
        pins: targets.map((target) => ({
          target: target.name,
          sprite: target.sprite,
          pin: findPin(format, species, attacks, target),
        })),
        coverage: stabCoverage(format, species, attacks, targets),
      };
    }),
  );
}
