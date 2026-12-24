import type { FormatSpecies, GameFormat } from "@/lib/format";
import { dependableAttacks } from "./attacks";
import { findPins, type Pin } from "./pins";
import { stabCoverage, type StabCoverage } from "./stab-coverage";
import { teraOf, type Tera } from "./tera";

type NamedMove = { name: string; type: string };

/** What one Pokémon threatens the other Roster with. */
export type Threat = {
  name: string;
  sprite: string;
  /** The type it has Terastallized into. */
  tera?: string;
  /** One for each target, in Roster order. */
  targets: { name: string; sprite: string; tera?: string; pins: Pin[] }[];
  /** Attacks that aren't a Pin on anyone, in name order. */
  pinless: NamedMove[];
  coverage: StabCoverage;
};

/**
 * What a Roster can do to another, from the moves and abilities its Pokémon could have. Passing
 * what it was `before` anyone Terastallized saves working out the Pins that stay the same.
 */
export function rosterThreats(
  format: GameFormat,
  roster: readonly FormatSpecies[],
  targets: readonly FormatSpecies[],
  teras: { roster?: readonly Tera[]; targets?: readonly Tera[] } = {},
  before: readonly Threat[] = [],
): Promise<Threat[]> {
  return Promise.all(
    roster.map(async (species) => {
      const tera = teraOf(teras.roster, species.name);
      const attacks = await dependableAttacks(format, species, tera);
      const pinned = targets.map((target) => {
        const targetTera = teraOf(teras.targets, target.name);
        const same = tera || targetTera ? undefined : pinsBefore(before, species, target);
        const pins =
          same ??
          findPins(format, species, attacks, target, { attacker: tera, target: targetTera });
        return { name: target.name, sprite: target.sprite, tera: targetTera, pins };
      });
      const pinning = new Set(pinned.flatMap(({ pins }) => pins.map((pin) => pin.move)));
      return {
        name: species.name,
        sprite: species.sprite,
        tera,
        targets: pinned,
        pinless: attacks
          .filter((move) => !pinning.has(move.name))
          .map(({ name, attack }) => ({ name, type: attack.type }))
          .toSorted((a, b) => a.name.localeCompare(b.name)),
        coverage: stabCoverage(format, species, attacks, targets, {
          attacker: tera,
          team: teras.targets,
        }),
      };
    }),
  );
}

function pinsBefore(
  before: readonly Threat[],
  attacker: FormatSpecies,
  target: FormatSpecies,
): Pin[] | undefined {
  return before
    .find(({ name }) => name === attacker.name)
    ?.targets.find(({ name }) => name === target.name)?.pins;
}

/** What Terastallizing changed for one Pokémon. */
export type TeraEffect = {
  /** For each target it changed: the moves that became a Pin on it, and the ones that stopped. */
  targets: Record<string, { gained: string[]; lost: NamedMove[] }>;
  neutralBefore: number;
  superEffectiveBefore: number;
};

/** A threat, with what Terastallizing changed if any Pokémon has. */
export type ShownThreat = Threat & { effect?: TeraEffect };

/** Compares a Pokémon's threats with what they were before anyone Terastallized. */
export function teraEffect(before: Threat, after: Threat): TeraEffect {
  const targets: TeraEffect["targets"] = {};
  for (const { name, pins } of after.targets) {
    const old = before.targets.find((target) => target.name === name)?.pins ?? [];
    const gained = pins.filter((pin) => !old.some((o) => o.move === pin.move));
    const lost = old.filter((pin) => !pins.some((p) => p.move === pin.move));
    if (gained.length + lost.length === 0) continue;
    targets[name] = {
      gained: gained.map((pin) => pin.move),
      lost: lost.map(({ move, type }) => ({ name: move, type })),
    };
  }
  return {
    targets,
    neutralBefore: before.coverage.neutral,
    superEffectiveBefore: before.coverage.superEffective,
  };
}
