"use client";

import { useState } from "react";
import { DraftBoard, type MonState } from "@/app/(league)/draft/draft-board";
import { MonButton, TILE_GRID } from "@/app/(league)/draft/mon-tile";
import { ConfirmButton } from "@/components/confirm-button";
import { Sprite } from "@/components/sprite";
import { refund } from "@/lib/season/trades";
import type { SearchFacts } from "@/lib/season/mon-search";
import type { DraftMon } from "@/lib/season/types";

/** A Coach chooses whom to drop and which Free Agent takes the place. */
export function TradeForm({
  roster,
  mons,
  facts,
  takenBy,
  teraCaptains,
  pointsLeft,
  left,
  trade,
}: {
  roster: DraftMon[];
  /** Everyone who can be drafted. */
  mons: DraftMon[];
  facts: SearchFacts;
  /** Who has each Pokémon that isn't a Free Agent. */
  takenBy: ReadonlyMap<string, string>;
  teraCaptains: string[];
  pointsLeft: number;
  left: number;
  trade: (drop: string, add: string) => Promise<string | null>;
}) {
  const [dropId, setDropId] = useState<string | null>(null);
  const [addId, setAddId] = useState<string | null>(null);
  const drop = roster.find((m) => m.id === dropId);
  // Until they choose, whoever fits after dropping their dearest.
  const back = (drop ? [drop] : roster).map((m) => refund(m, teraCaptains));
  const most = pointsLeft + Math.max(0, ...back);
  const stateOf = (m: DraftMon): MonState => {
    const owner = takenBy.get(m.id);
    if (owner) return { refused: `on ${owner}'s roster`, gone: true };
    if ((m.points ?? 0) > most) return { refused: "more than you can spend" };
    return { chosen: m.id === addId };
  };
  // Someone else may have taken it, or a cheaper Pokémon to drop may have put it out of reach.
  const add = mons.find((m) => m.id === addId && !stateOf(m).refused);

  return (
    <div className="space-y-6">
      <section aria-label="Who to drop" className="space-y-3">
        <h2 className="font-medium">Who to drop</h2>
        <ul className={TILE_GRID}>
          {roster.map((m) => (
            <li key={m.id}>
              <MonButton
                mon={m}
                captain={teraCaptains.includes(m.id)}
                pressed={m.id === dropId}
                onClick={() => setDropId(m.id)}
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
          onPick={(m) => setAddId(m.id)}
          searchLabel="Search free agents"
          canAfford={(m) => !stateOf(m).refused}
        />
      </section>
      <div className="sticky bottom-4 z-10 flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface-2 p-3 text-sm">
        {drop && <Sprite id={drop.sprite} size={48} />}
        {drop && add && (
          <>
            <span aria-hidden>→</span>
            <Sprite id={add.sprite} size={48} />
          </>
        )}
        {drop && add ? (
          <ConfirmButton
            key={`${drop.id} ${add.id}`}
            primary
            action={() => trade(drop.id, add.id)}
            label={`Trade ${drop.name} for ${add.name}`}
            warning={`This uses 1 of your ${left} free agent ${left === 1 ? "trade" : "trades"} left.${
              teraCaptains.includes(drop.id)
                ? ` ${drop.name} is a Tera Captain, so you can name another afterwards.`
                : ""
            }`}
          />
        ) : (
          <span>{drop ? "Choose a free agent to take the place." : "Choose who to drop."}</span>
        )}
        <span className="text-muted">
          {drop
            ? add
              ? `You'd have ${most - (add.points ?? 0)} points left.`
              : `You can spend up to ${most} points.`
            : `You have ${pointsLeft} points left.`}
        </span>
      </div>
    </div>
  );
}
