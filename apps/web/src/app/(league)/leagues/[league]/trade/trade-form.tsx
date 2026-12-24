"use client";

import { useState } from "react";
import { MonPicker } from "@/app/(league)/draft/mon-picker";
import { MonButton, TILE_GRID } from "@/app/(league)/draft/mon-tile";
import { ConfirmButton } from "@/components/confirm-button";
import { Sprite } from "@/components/sprite";
import type { DraftMon } from "@/lib/season/types";

/** A Coach chooses whom to drop and which Free Agent takes the place. */
export function TradeForm({
  roster,
  agents,
  teraCaptains,
  pointsLeft,
  left,
  trade,
}: {
  roster: DraftMon[];
  agents: DraftMon[];
  teraCaptains: string[];
  pointsLeft: number;
  left: number;
  trade: (drop: string, add: string) => Promise<string | null>;
}) {
  const [dropId, setDropId] = useState<string | null>(null);
  const [addId, setAddId] = useState<string | null>(null);
  const drop = roster.find((m) => m.id === dropId);
  const most = pointsLeft + (drop?.points ?? 0);
  // Someone else may have taken it, or a cheaper Pokémon to drop may have put it out of reach.
  const add = agents.find((m) => m.id === addId && (m.points ?? 0) <= most);

  return (
    <div className="space-y-6">
      <section aria-label="Who to drop" className="space-y-3">
        <h2 className="font-medium">Who to drop</h2>
        <ul className={TILE_GRID}>
          {roster.map((m) => (
            <li key={m.id}>
              <MonButton mon={m} pressed={m.id === dropId} onClick={() => setDropId(m.id)} />
            </li>
          ))}
        </ul>
      </section>
      <MonPicker
        title="Free agents"
        mons={agents}
        most={drop && most}
        chosenId={add?.id ?? null}
        onChoose={setAddId}
      />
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
          <span>
            {drop ? "Choose a free agent to take the place." : "Choose who to drop first."}
          </span>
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
