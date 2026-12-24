import type { Metadata } from "next";
import { Explain } from "@/components/explain";
import { BOTH_SIDES, Dot, SideLabel, SIDES } from "@/components/team-label";
import { currentMatchup } from "@/lib/prep/matchup";
import { supportMoveGrid } from "@/lib/prep/support-moves";
import { typeGaps, type TypeRow } from "@/lib/prep/type-gaps";
import { Card } from "./card";

export const metadata: Metadata = { title: "Prep Sheet" };

/** Worked out once per build, because the Rosters are samples. */
async function supportMoves() {
  "use cache";
  const { format, you, opponent } = currentMatchup();
  return supportMoveGrid(format, {
    you: you.species.map((s) => s.name),
    opponent: opponent.species.map((s) => s.name),
  });
}

export default async function PrepPage() {
  const matchup = currentMatchup();
  const ranked = BOTH_SIDES.flatMap((side) =>
    matchup[side].species.map((s) => ({ side, name: s.name, speed: s.baseStats.spe })),
  ).toSorted((a, b) => b.speed - a.speed);
  const groups = await supportMoves();

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <Card title="Base Speed, fastest first">
        <p className="flex gap-4 text-xs text-muted">
          <SideLabel side="you" />
          <SideLabel side="opponent" />
        </p>
        <ol className="divide-y divide-border text-sm">
          {ranked.map(({ side, name, speed }) => (
            <li key={`${side} ${name}`} className="flex items-center gap-2 py-1.5">
              <Dot className={SIDES[side].color} />
              <span className="sr-only">{SIDES[side].label}:</span>
              <span className="min-w-0 flex-1 truncate">{name}</span>
              <span className="font-medium tabular-nums">{speed}</span>
            </li>
          ))}
        </ol>
      </Card>
      <div className="min-w-0 space-y-4">
        <Card
          title="Biggest type gaps"
          intro="The attacking types each team handles worst. Goes by type alone, so abilities such as Levitate aren't counted."
        >
          <div className="grid gap-6 sm:grid-cols-2">
            {BOTH_SIDES.map((side) => (
              <div key={side} className="space-y-2 text-sm">
                <GapTable side={side} rows={matchup[side].typeRows} />
              </div>
            ))}
          </div>
        </Card>
        <Card
          title="Support moves"
          intro="Who can learn each move. Hover or tap a move to see what it does."
        >
          <table className="w-full table-fixed text-sm">
            <colgroup>
              <col className="w-28 sm:w-36" />
              <col />
              <col />
            </colgroup>
            <thead className="text-left text-xs text-muted">
              <tr>
                <th className="pb-2 font-medium">Move</th>
                {BOTH_SIDES.map((side) => (
                  <th key={side} className="pb-2 pl-3 font-medium">
                    <SideLabel side={side} />
                  </th>
                ))}
              </tr>
            </thead>
            {groups.map(({ job, moves, unlearned }) => (
              <tbody key={job}>
                <tr>
                  <th colSpan={3} scope="colgroup" className="pt-3 pb-1 text-left font-semibold">
                    {job}
                  </th>
                </tr>
                {moves.map((move) => (
                  <tr key={move.name} className="border-t border-border align-top">
                    <th scope="row" className="py-1.5 text-left font-normal">
                      <Explain
                        id={`move-${move.name.toLowerCase().replaceAll(" ", "-")}`}
                        term={move.name}
                      >
                        {move.description}
                      </Explain>
                    </th>
                    {BOTH_SIDES.map((side) => (
                      <td key={side} className="py-1.5 pl-3 text-muted">
                        {move[side].join(", ") || "–"}
                      </td>
                    ))}
                  </tr>
                ))}
                {unlearned.length > 0 && (
                  <tr className="border-t border-border">
                    <td colSpan={3} className="py-1.5 text-xs text-muted">
                      Nobody learns {unlearned.join(", ")}.
                    </td>
                  </tr>
                )}
              </tbody>
            ))}
          </table>
        </Card>
      </div>
    </div>
  );
}

function GapTable({ side, rows }: { side: "you" | "opponent"; rows: readonly TypeRow[] }) {
  const { worst, unresisted } = typeGaps(rows);
  return (
    <>
      <table className="w-full tabular-nums">
        <caption className="pb-2 text-left font-medium">
          <SideLabel side={side} />
        </caption>
        <thead className="text-xs text-muted">
          <tr className="border-b border-border">
            <th className="pb-1 text-left font-medium">Type</th>
            <th className="pb-1 text-right font-medium">Weak</th>
            <th className="pb-1 text-right font-medium">
              <Explain id={`resist-${side}`} term="Resist">
                How many resist the type or are immune to it.
              </Explain>
            </th>
            <th className="pb-1 text-right font-medium">
              <Explain id={`gap-${side}`} term="Gap">
                The number weak to the type, minus the number that resist it or are immune.
              </Explain>
            </th>
          </tr>
        </thead>
        <tbody>
          {worst.map(({ type, weak, resist, gap }) => (
            <tr key={type} className="border-b border-border">
              <th scope="row" className="py-1.5 text-left font-normal">
                {type}
              </th>
              <td className="text-right text-muted">{weak}</td>
              <td className="text-right text-muted">{resist}</td>
              <td className="text-right font-medium">{gap > 0 ? `+${gap}` : gap}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-muted">
        Types nobody resists:{" "}
        <span className="text-foreground">{unresisted.join(", ") || "none"}</span>
      </p>
    </>
  );
}
