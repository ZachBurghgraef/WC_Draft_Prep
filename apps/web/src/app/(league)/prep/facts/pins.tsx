import { Explain } from "@/components/explain";
import { Sprite } from "@/components/sprite";
import { BOTH_SIDES, SIDES, type Side } from "@/components/team-label";
import type { Pin } from "@/lib/prep/pins";
import type { Threat } from "@/lib/prep/threats";
import { SectionHeading } from "../section-heading";
import { PokemonName, TeamCard } from "./team-card";

const OTHER: Record<Side, Side> = { you: "opponent", opponent: "you" };

/** Every knockout one Pokémon can force on another, for each Roster. */
export function Pins(threats: Record<Side, readonly Threat[]>) {
  return (
    <section>
      <SectionHeading eyebrow="Forced knockouts" title="Pins">
        <p className="max-w-xl text-right">
          If it lands, one hit always knocks out from full health, even at the target&apos;s
          bulkiest. A Focus Sash or Tera could still save it, and Speed isn&apos;t counted. Click a
          move for the set
        </p>
      </SectionHeading>
      <div className="space-y-4">
        {BOTH_SIDES.map((side) => (
          <PinTable key={side} side={side} threats={threats[side]} />
        ))}
      </div>
    </section>
  );
}

function PinTable({ side, threats }: { side: Side; threats: readonly Threat[] }) {
  const count = threats.flatMap((t) => t.pins).filter(({ pin }) => pin).length;
  return (
    <TeamCard side={side} note={`${count} ${count === 1 ? "Pin" : "Pins"}`}>
      <table
        aria-label={`${SIDES[side].label} Pins`}
        className="w-full min-w-5xl table-fixed border-separate border-spacing-0.5 text-center text-xs"
      >
        <colgroup>
          <col className="w-44" />
        </colgroup>
        <thead>
          <tr>
            <th
              scope="col"
              className="border border-border bg-surface-2 px-3 text-left font-mono text-[0.65rem] font-medium text-muted uppercase"
            >
              Knocks out
            </th>
            {threats[0]?.pins.map(({ target, sprite }) => (
              <th
                key={target}
                scope="col"
                className={`border p-1 font-bold ${SIDES[OTHER[side]].tile}`}
              >
                <span className="flex flex-col items-center">
                  <Sprite id={sprite} size={34} />
                  {target}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {threats.map(({ name, sprite, pins }) => (
            <tr key={name} className="h-13">
              <th scope="row" className="border border-border bg-surface-2 px-3">
                <PokemonName name={name} sprite={sprite} />
              </th>
              {pins.map(({ target, pin }) =>
                pin ? (
                  <td key={target} className={`border ${SIDES[side].tile}`}>
                    <span className="block font-bold">
                      <Explain
                        id={`pin-${side}-${name}-${target}`.toLowerCase().replaceAll(/\W+/g, "-")}
                        term={pin.move}
                        quiet
                      >
                        {explainPin(name, target, pin)}
                      </Explain>
                    </span>
                    <span className="block text-[0.65rem] text-muted">
                      {pin.item ?? "Any item"}
                      {pin.accuracy < 100 && ` · hits ${pin.accuracy}%`}
                    </span>
                  </td>
                ) : (
                  <td key={target} className="bg-[#2b3037]/50">
                    <span className="sr-only">None</span>
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </TeamCard>
  );
}

function explainPin(name: string, target: string, pin: Pin) {
  const set = [pin.nature, pin.evs, pin.item ?? "any item", pin.ability].filter(Boolean);
  return [
    `${name}'s set: ${set.join(", ")}.`,
    `Takes ${pin.low} to ${pin.high}% of ${target}'s health.`,
    ...(pin.accuracy < 100 ? [`Hits ${pin.accuracy}% of the time.`] : []),
    pin.brokenBy.length > 0
      ? `${target} can survive with: ${pin.brokenBy.join(", ")}.`
      : "No berry, item or single boost saves it.",
  ].join("\n");
}
