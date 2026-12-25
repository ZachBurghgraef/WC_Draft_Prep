import type { Metadata } from "next";
import { Explain } from "@/components/explain";
import { BOTH_SIDES, Dot, SideLabel, SIDES } from "@/components/team-label";
import { loadMatchup, oneParam } from "@/lib/prep/load";
import { matchupOf } from "@/lib/prep/matchup";
import { typeGaps, type TypeRow } from "@/lib/prep/type-gaps";
import { Card } from "./card";
import { MatchupBar } from "./matchup-bar";
import { SupportMoves } from "./support-moves";

export const metadata: Metadata = { title: "Prep Sheet" };

export default async function PrepPage({ searchParams }: PageProps<"/prep">) {
  const loaded = await loadMatchup(oneParam((await searchParams).vs));
  const matchup = matchupOf(loaded.rosters);
  const ranked = BOTH_SIDES.flatMap((side) =>
    matchup[side].species.map((s) => ({ side, name: s.name, speed: s.baseStats.spe })),
  ).toSorted((a, b) => b.speed - a.speed);

  return (
    <div className="space-y-10">
      <MatchupBar matchup={loaded} />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card title="Base Speed, fastest first">
          <p className="flex gap-4 text-xs text-muted">
            <SideLabel side="you" />
            <SideLabel side="opponent" />
          </p>
          <ol
            className="grid grid-flow-col gap-x-6 text-sm"
            style={{ gridTemplateRows: `repeat(${Math.ceil(ranked.length / 2)}, auto)` }}
          >
            {ranked.map(({ side, name, speed }) => (
              <li
                key={`${side} ${name}`}
                className="flex items-center gap-2 border-b border-border py-1.5"
              >
                <Dot className={SIDES[side].color} />
                <span className="sr-only">{SIDES[side].label}:</span>
                <span className="min-w-0 flex-1 truncate">{name}</span>
                <span className="font-medium tabular-nums">{speed}</span>
              </li>
            ))}
          </ol>
        </Card>
        <Card
          title="Biggest type gaps"
          intro="The attacking types each team handles worst. Counts abilities a Pokémon could have, such as Levitate."
        >
          <div className="grid gap-6 sm:grid-cols-2">
            {BOTH_SIDES.map((side) => (
              <div key={side} className="space-y-2 text-sm">
                <GapTable side={side} rows={matchup[side].typeRows} />
              </div>
            ))}
          </div>
        </Card>
      </div>
      <SupportMoves matchup={loaded.rosters} />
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
          {worst.map(({ type, weak, resist, immune, gap }) => (
            <tr key={type} className="border-b border-border">
              <th scope="row" className="py-1.5 text-left font-normal">
                {type}
              </th>
              <td className="text-right text-muted">{weak}</td>
              <td className="text-right text-muted">{resist + immune}</td>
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
