"use client";

import { useMemo, useState } from "react";
import { DraftBoard, type MonState } from "@/app/(league)/draft/draft-board";
import { MonButton, TILE_GRID } from "@/app/(league)/draft/mon-tile";
import { ComparisonDialog } from "@/app/(league)/draft/swap/comparison";
import { TradePreview } from "@/app/(league)/draft/swap/preview";
import { ConfirmButton } from "@/components/confirm-button";
import type { TypeChart } from "@/lib/coverage";
import type { BaseStats } from "@/lib/dex";
import { coverageChanges } from "@/lib/planner/compare";
import { draftRules, type Limits, type Roster } from "@/lib/season/draft-rules";
import type { SearchFacts } from "@/lib/season/mon-search";
import type { DraftMon } from "@/lib/season/types";

/** A Coach chooses whom to drop and which Free Agent takes the place. */
export function TradeForm({
  roster,
  limits,
  mons,
  facts,
  takenBy,
  left,
  freeReplacement,
  types,
  chart,
  stats,
  formatId,
  trade,
}: {
  roster: Roster;
  limits: Limits;
  /** Everyone who can be drafted. */
  mons: DraftMon[];
  facts: SearchFacts;
  /** Who has each Pokémon that isn't a Free Agent. */
  takenBy: ReadonlyMap<string, string>;
  left: number;
  /** Whether replacing a Tera Captain they drop is free. */
  freeReplacement: boolean;
  types: string[];
  chart: TypeChart;
  /** By Pokémon id. */
  stats: Record<string, BaseStats>;
  formatId: string;
  trade: (drop: string, add: string) => Promise<string | null>;
}) {
  const [dropId, setDropId] = useState<string | null>(null);
  const [addId, setAddId] = useState<string | null>(null);
  const [comparing, setComparing] = useState(false);
  const rules = useMemo(() => draftRules(limits, mons, takenBy), [limits, mons, takenBy]);
  const drop = roster.mons.find((m) => m.id === dropId);
  const { pointsLeft } = rules.tally(drop ? rules.dropping(roster, drop.id) : roster);
  const stateOf = (m: DraftMon): MonState => {
    const owner = takenBy.get(m.id);
    if (owner) return { refused: `on ${owner}'s roster`, gone: true };
    // Until they choose whom to drop, whoever could take anyone's place.
    const refusals = (drop ? [drop] : roster.mons).map((d) => rules.whyNotTrade(roster, d.id, m));
    const [refused] = refusals;
    if (refused && refusals.every((r) => r !== null)) {
      const why = drop ? refused.message : "doesn't fit, whoever you drop";
      return { refused: why, explain: drop && refused.code === "same-species" };
    }
    return { chosen: m.id === addId };
  };
  // Someone else may have taken it, or a cheaper Pokémon to drop may have put it out of reach.
  const add = mons.find((m) => m.id === addId && !stateOf(m).refused);

  const confirm = drop && add && (
    <ConfirmButton
      key={`${drop.id} ${add.id}`}
      primary
      action={() => trade(drop.id, add.id)}
      label={`Trade ${drop.name} for ${add.name}`}
      warning={`This uses 1 of your ${left} free agent ${left === 1 ? "trade" : "trades"} left.${
        roster.captains.includes(drop.id)
          ? ` ${drop.name} is a Tera Captain, so you can name another afterwards${
              freeReplacement ? " without using a captain change" : ""
            }.`
          : ""
      }`}
    />
  );
  const lists = (
    <>
      <section aria-label="Who to drop" className="space-y-3">
        <h2 className="font-medium">Who to drop</h2>
        <ul className={TILE_GRID}>
          {roster.mons.map((m) => (
            <li key={m.id}>
              <MonButton
                mon={m}
                captain={roster.captains.includes(m.id)}
                pressed={m.id === dropId}
                leaving
                onClick={() => {
                  setDropId(m.id);
                  setComparing(true);
                }}
              />
            </li>
          ))}
        </ul>
      </section>
      <section aria-label="Free agents" className="space-y-3">
        <h2 className="font-medium">
          Free agents ({mons.filter((m) => !takenBy.has(m.id)).length})
        </h2>
        <DraftBoard
          mons={mons}
          facts={facts}
          stateOf={stateOf}
          onPick={(m) => {
            setAddId(m.id);
            setComparing(true);
          }}
          searchLabel="Search free agents"
          joining
          canAfford={(m) => !stateOf(m).refused}
        />
      </section>
    </>
  );
  const kept = drop && rules.dropping(roster, drop.id);
  const after = kept && add && { ...kept, mons: [...kept.mons, add] };

  return (
    <div className="space-y-6">
      <TradePreview
        roster={roster}
        drop={drop}
        add={add}
        rules={rules}
        types={types}
        chart={chart}
        stats={stats}
        board={lists}
      >
        {confirm ? (
          !comparing && (
            <>
              {confirm}
              <button type="button" onClick={() => setComparing(true)} className="underline">
                Compare them
              </button>
            </>
          )
        ) : (
          <span>
            {drop
              ? `Choose a free agent to take the place. You can spend up to ${pointsLeft} points.`
              : "Choose who to drop, then point at a free agent to see what would change."}
          </span>
        )}
      </TradePreview>
      {comparing && drop && add && after && (
        <ComparisonDialog
          from={{
            mon: drop,
            stats: stats[drop.id]!,
            pointsLeft: rules.tally(roster).pointsLeft,
            captain: roster.captains.includes(drop.id),
          }}
          to={{ mon: add, stats: stats[add.id]!, pointsLeft: rules.tally(after).pointsLeft }}
          coverage={coverageChanges(chart, types, roster, after)}
          formatId={formatId}
          onClose={() => setComparing(false)}
        >
          {confirm}
        </ComparisonDialog>
      )}
    </div>
  );
}
