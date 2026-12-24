import { Sprite } from "@/components/sprite";
import { BOTH_SIDES, SIDES, type Side } from "@/components/team-label";
import { TypeBadge } from "@/components/type-badge";
import type { Resister } from "@/lib/prep/stab-coverage";
import type { ShownThreat } from "@/lib/prep/threats";
import { SectionHeading } from "../section-heading";
import { CoverageMove } from "./coverage-move";
import { PokemonName, TeamCard } from "./team-card";

const OTHER: Record<Side, Side> = { you: "opponent", opponent: "you" };
const HEAD = "px-3 py-2 font-medium";

/** How well each Pokémon's own types hit the other team, and its best move of each other type. */
export function StabCoverageTables(threats: Record<Side, readonly ShownThreat[]>) {
  return (
    <section>
      <SectionHeading eyebrow="General threats" title="STAB coverage">
        <p className="max-w-xl text-right">
          STAB is the bonus for moves of a Pokémon&apos;s own type. Yellow moves do at least normal
          damage to something that resists its STAB types. Hover to see what, or click to add the
          move to your set
        </p>
      </SectionHeading>
      <div className="space-y-4">
        {BOTH_SIDES.map((side) => (
          <TeamCard key={side} side={side}>
            <table
              aria-label={`${SIDES[side].label} STAB coverage`}
              className="w-full min-w-5xl border border-border text-left text-xs"
            >
              <thead className="bg-surface-2 font-mono text-[0.65rem] text-muted uppercase">
                <tr>
                  <th scope="col" className={HEAD}>
                    Pokémon
                  </th>
                  <th scope="col" className={HEAD}>
                    STAB
                  </th>
                  <th
                    scope="col"
                    className={HEAD}
                    title="How many take at least normal damage from the better of its STAB types"
                  >
                    Neutral+
                  </th>
                  <th scope="col" className={HEAD}>
                    Super
                  </th>
                  <th scope="col" className={HEAD}>
                    Resisted by
                  </th>
                  <th scope="col" className={HEAD}>
                    Best move of each other type
                  </th>
                </tr>
              </thead>
              <tbody>
                {threats[side].map(({ name, sprite, tera, targets, coverage, effect }) => (
                  <tr key={name} className="border-t border-border">
                    <th scope="row" className="px-3 py-1.5 whitespace-nowrap">
                      <PokemonName name={name} sprite={sprite} tera={tera} />
                    </th>
                    <td className="px-3">
                      <span className="flex gap-1">
                        {coverage.types.map((type) => (
                          <TypeBadge key={type} type={type} className="w-9 py-0.5 text-[0.65rem]" />
                        ))}
                      </span>
                    </td>
                    <td className="px-3 font-mono text-sm">
                      <span className={coverage.resisters.length === 0 ? "text-[#a5dc95]" : ""}>
                        {coverage.neutral}
                      </span>
                      <span className="text-muted">/{targets.length}</span>
                      <Before now={coverage.neutral} before={effect?.neutralBefore} />
                    </td>
                    <td className="px-3 font-mono text-sm">
                      {coverage.superEffective}
                      <Before now={coverage.superEffective} before={effect?.superEffectiveBefore} />
                    </td>
                    <td className="px-3 py-1.5">
                      <Resisters side={OTHER[side]} resisters={coverage.resisters} />
                    </td>
                    <td className="px-3 py-1.5">
                      <ul className="flex flex-wrap gap-1">
                        {coverage.others.map((move) => (
                          <CoverageMove key={move.name} side={side} pokemon={name} move={move} />
                        ))}
                      </ul>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TeamCard>
        ))}
      </div>
    </section>
  );
}

/** What a count was before anyone Terastallized, if that changed it. */
function Before({ now, before = now }: { now: number; before?: number }) {
  if (now === before) return null;
  return (
    <span className="block font-sans text-[0.65rem] whitespace-nowrap text-accent">
      was {before}
    </span>
  );
}

function Resisters({ side, resisters }: { side: Side; resisters: readonly Resister[] }) {
  if (resisters.length === 0) return <b className="text-[#a5dc95]">Nobody</b>;
  return (
    <ul className="flex gap-1">
      {resisters.map(({ name, sprite, multiplier, ability }) => {
        const text = `${name} takes ${multiplier}×${ability ? ` with ${ability}` : ""}`;
        return (
          <li
            key={name}
            title={text}
            className={`grid size-9 shrink-0 place-items-center rounded-lg border ${SIDES[side].tile}`}
          >
            <Sprite id={sprite} size={32} />
            <span className="sr-only">{text}</span>
          </li>
        );
      })}
    </ul>
  );
}
