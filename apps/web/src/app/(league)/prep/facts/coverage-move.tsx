"use client";

import { useState } from "react";
import { Sprite } from "@/components/sprite";
import { SIDES, type Side } from "@/components/team-label";
import { TypeBadge } from "@/components/type-badge";
import type { OtherMove } from "@/lib/prep/stab-coverage";
import { MoveButton } from "./move-dialog";

const AND = new Intl.ListFormat("en");
const OTHER: Record<Side, Side> = { you: "opponent", opponent: "you" };

/**
 * A Pokémon's best move of a type. It is yellow if it is super effective against something that
 * resists the Pokémon's STAB types, and hovering over it shows what.
 */
export function CoverageMove({
  side,
  pokemon,
  move,
}: {
  side: Side;
  pokemon: string;
  move: OtherMove;
}) {
  const [hover, setHover] = useState<{ left: number; top: number } | null>(null);
  const { name, type, category, accuracy, answers, safer } = move;
  const useful = answers.length > 0;
  const about = `${type}, ${category.toLowerCase()}, ${accuracy === 100 ? "always hits" : `hits ${accuracy}% of the time`}.`;
  const reason = `${name} is super effective against ${AND.format(answers.map((a) => a.name))}, which ${answers.length === 1 ? "resists" : "resist"} ${pokemon}'s own types.`;
  const show = (event: React.SyntheticEvent<HTMLElement>) => {
    const { left, bottom } = event.currentTarget.getBoundingClientRect();
    setHover({ left: Math.min(left, window.innerWidth - 270), top: bottom + 4 });
  };
  const hide = () => {
    setHover(null);
  };
  return (
    <li
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
      onWheel={hide}
      className={`flex items-center gap-1 rounded-md border bg-surface-2 py-0.5 pr-1.5 pl-0.5 whitespace-nowrap ${
        useful ? "border-accent" : "border-border text-muted"
      }`}
    >
      <TypeBadge type={type} className="w-8 text-[0.6rem]" />
      <MoveButton
        clicked={{
          side,
          pokemon,
          move: name,
          type,
          facts: [about, ...(useful ? [reason] : [])],
          safer: safer?.name,
        }}
      />
      {accuracy < 100 && <span className="text-[0.6rem] text-muted">{accuracy}%</span>}
      {safer && (
        <span className="text-[0.65rem] text-muted">
          or {safer.name}
          {safer.accuracy < 100 && ` ${safer.accuracy}%`}
        </span>
      )}
      {hover && (
        // Fixed, so the table's scrolling box doesn't cut it off.
        <div
          role="tooltip"
          style={hover}
          className="pointer-events-none fixed z-50 w-64 space-y-2 rounded-lg border border-border bg-surface-2 p-3 text-xs whitespace-normal text-foreground shadow-xl"
        >
          {useful && (
            <div className="flex gap-1">
              {answers.map((answer) => (
                <span
                  key={answer.name}
                  className={`grid size-14 place-items-center rounded-lg border ${SIDES[OTHER[side]].tile}`}
                >
                  <Sprite id={answer.sprite} size={50} />
                </span>
              ))}
            </div>
          )}
          <p>{useful ? reason : about}</p>
        </div>
      )}
    </li>
  );
}
