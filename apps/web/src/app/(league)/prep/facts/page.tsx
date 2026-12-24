import type { Metadata } from "next";
import { BOTH_SIDES, SideLabel } from "@/components/team-label";
import type { FormatSpecies, StatId } from "@/lib/format";
import { currentMatchup } from "@/lib/prep/matchup";
import type { TypeRow } from "@/lib/prep/type-gaps";
import { speedRow } from "@/lib/speed";
import { Card } from "../card";
import { SpeedTiers } from "./speed-tiers";

export const metadata: Metadata = { title: "Matchup Facts" };

const STATS: readonly { id: StatId; label: string }[] = [
  { id: "hp", label: "HP" },
  { id: "atk", label: "Atk" },
  { id: "def", label: "Def" },
  { id: "spa", label: "SpA" },
  { id: "spd", label: "SpD" },
  { id: "spe", label: "Spe" },
];

const TOTALS = { weak: "Weak", resist: "Resist or immune", gap: "Gap" } as const;

export default function FactsPage() {
  const matchup = currentMatchup();
  const speeds = BOTH_SIDES.flatMap((side) =>
    matchup[side].species.map((s) => speedRow(matchup.format, side, s.name)),
  );
  return (
    <div className="space-y-4">
      <Card
        title="How fast each Pokémon can be"
        intro="Where two bars overlap, either Pokémon could move first. Click one of yours at a speed to give it that speed. Assigned speeds reset when you leave this tab."
      >
        <SpeedTiers rows={speeds} />
      </Card>
      <Card
        title="How each Pokémon takes each type"
        intro="Damage multipliers by type alone, so abilities such as Levitate aren't counted. Blank means normal damage."
      >
        {BOTH_SIDES.map((side) => (
          <div key={side} className="overflow-x-auto">
            <TypeTable side={side} {...matchup[side]} />
          </div>
        ))}
      </Card>
      <Card title="Base stats">
        <div className="grid gap-6 lg:grid-cols-2">
          {BOTH_SIDES.map((side) => (
            <div key={side} className="overflow-x-auto">
              <StatTable side={side} species={matchup[side].species} />
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function multiplierLabel(m: number) {
  if (m === 1) return "";
  return m === 0.5 ? "½" : m === 0.25 ? "¼" : String(m);
}

function TypeTable({
  side,
  species,
  typeRows,
}: {
  side: "you" | "opponent";
  species: readonly FormatSpecies[];
  typeRows: readonly TypeRow[];
}) {
  return (
    <table className="w-full min-w-3xl text-center text-xs tabular-nums">
      <caption className="pt-2 pb-2 text-left text-sm font-medium">
        <SideLabel side={side} />
      </caption>
      <thead className="text-muted">
        <tr>
          <td className="sticky left-0 w-28 bg-surface" />
          {typeRows.map(({ type }) => (
            <th key={type} scope="col" className="px-0.5 pb-1 font-medium" title={type}>
              <abbr title={type} className="no-underline">
                {type.slice(0, 3)}
              </abbr>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {species.map((s, i) => (
          <tr key={s.id} className="border-t border-border">
            <th
              scope="row"
              className="sticky left-0 bg-surface py-1.5 pr-2 text-left text-sm font-normal whitespace-nowrap"
            >
              {s.name}
            </th>
            {typeRows.map(({ type, multipliers }) => {
              const m = multipliers[i] ?? 1;
              return (
                <td
                  key={type}
                  className={m > 1 ? "bg-red-500/20 text-red-200" : m < 1 ? "text-emerald-300" : ""}
                >
                  {multiplierLabel(m)}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
      <tfoot className="text-muted">
        {(["weak", "resist", "gap"] as const).map((total) => (
          <tr key={total} className="border-t border-border">
            <th scope="row" className="sticky left-0 bg-surface py-1 text-left font-medium">
              {TOTALS[total]}
            </th>
            {typeRows.map((row) => (
              <td key={row.type} className={total === "gap" ? "text-foreground" : ""}>
                {total === "gap" && row.gap > 0 ? `+${row.gap}` : row[total]}
              </td>
            ))}
          </tr>
        ))}
      </tfoot>
    </table>
  );
}

function StatTable({
  side,
  species,
}: {
  side: "you" | "opponent";
  species: readonly FormatSpecies[];
}) {
  return (
    <table className="w-full text-right text-sm tabular-nums">
      <caption className="pb-2 text-left font-medium">
        <SideLabel side={side} />
      </caption>
      <thead className="text-xs text-muted">
        <tr>
          <th className="text-left font-medium">Pokémon</th>
          {STATS.map(({ id, label }) => (
            <th key={id} className="pb-1 pl-2 font-medium">
              {label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {species.map((s) => (
          <tr key={s.id} className="border-t border-border">
            <th scope="row" className="py-1.5 text-left font-normal">
              {s.name}
            </th>
            {STATS.map(({ id }) => (
              <td key={id} className="pl-2">
                {s.baseStats[id]}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
