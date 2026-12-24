"use client";

import { useState, type PointerEvent } from "react";
import type { SpeedMarks, SpeedRow } from "@/lib/speed";

/**
 * How fast each Pokémon can be, as a bar with marks at 0, 252 and 252+ Speed EVs, so overlaps are
 * easy to see. The design is in `.scratch/matchup-prep/spec.md` (Speed tiers).
 */

const SIDES = {
  you: { label: "You", color: "bg-blue-500" },
  opponent: { label: "Opponent", color: "bg-orange-500" },
} as const;
const BOOSTED = "bg-emerald-500";

const COLUMNS = "grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-x-3";
const MARK_HEIGHTS = ["h-3", "h-4", "h-6"] as const;

type Props = {
  rows: readonly SpeedRow[];
  /** Also show each Pokémon at +1 Speed, in green. */
  showBoosted?: boolean;
  /** Where the vertical line rests until the pointer moves it. */
  line?: number;
};

export function SpeedChart({ rows, showBoosted = false, line }: Props) {
  const [pointer, setPointer] = useState<number>();
  const sorted = [...rows].sort((a, b) => b.normal[2] - a.normal[2]);
  const speeds = rows.flatMap((row) => [...row.normal, ...(showBoosted ? row.boosted : [])]);
  const low = Math.floor(Math.min(...speeds) / 50) * 50;
  const high = Math.ceil(Math.max(...speeds) / 50) * 50;
  const tick = high - low > 200 ? 100 : 50;
  const ticks = [];
  for (let t = Math.ceil(low / tick) * tick; t <= high; t += tick) ticks.push(t);

  const left = (speed: number) => `${((speed - low) / (high - low)) * 100}%`;
  const at = pointer ?? line;

  const follow = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const across = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
    setPointer(Math.round(low + across * (high - low)));
  };

  return (
    <figure className="space-y-3 text-xs">
      <div className="relative pt-7">
        <div className={`${COLUMNS} absolute inset-0`} aria-hidden>
          <div className="relative col-start-2 h-full">
            {ticks.map((t) => (
              <div
                key={t}
                className="absolute top-7 bottom-5 w-px bg-border"
                style={{ left: left(t) }}
              />
            ))}
          </div>
        </div>
        <ul>
          {sorted.map((row) => (
            <li key={`${row.side} ${row.name}`} className={`${COLUMNS} h-9`}>
              <span className="flex min-w-0 items-center gap-2 text-sm">
                <Dot className={SIDES[row.side].color} />
                <span className="truncate">{row.name}</span>
              </span>
              <span className="sr-only">
                {`${SIDES[row.side].label}: ${row.normal[0]} to ${row.normal[2]} Speed`}
                {showBoosted && `, ${row.boosted[0]} to ${row.boosted[2]} at +1`}
                {row.current !== undefined && `, this one has ${row.current}`}
              </span>
              <div className="relative h-full" aria-hidden>
                {showBoosted && <Bar marks={row.boosted} color={BOOSTED} left={left} />}
                <Bar marks={row.normal} color={SIDES[row.side].color} left={left} />
                {row.current !== undefined && (
                  <Diamond className="absolute top-1/2 -translate-1/2" left={left(row.current)} />
                )}
              </div>
            </li>
          ))}
        </ul>
        <div className={`${COLUMNS} h-5 text-muted`} aria-hidden>
          <div className="relative col-start-2 h-full">
            {ticks.map((t) => (
              <span
                key={t}
                className="absolute bottom-0 -translate-x-1/2 tabular-nums"
                style={{ left: left(t) }}
              >
                {t}
              </span>
            ))}
          </div>
        </div>
        {/* On top, so the line follows the pointer (or a finger) anywhere over the bars. */}
        <div className={`${COLUMNS} absolute inset-0`} aria-hidden>
          <div
            className="relative col-start-2 h-full cursor-crosshair touch-pan-y"
            onPointerDown={follow}
            onPointerMove={follow}
            onPointerLeave={() => setPointer(undefined)}
          >
            {at !== undefined && (
              <div
                className="pointer-events-none absolute top-6 bottom-5 w-px bg-foreground/80"
                style={{ left: left(at) }}
              >
                <span className="absolute bottom-full -translate-x-1/2 rounded bg-surface-2 px-2 py-0.5 whitespace-nowrap tabular-nums">
                  Speed {at}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
      <figcaption className="flex flex-wrap items-center gap-x-4 gap-y-2 text-muted">
        {(["you", "opponent"] as const).map((side) => (
          <span key={side} className="flex items-center gap-1.5">
            <Dot className={SIDES[side].color} />
            {SIDES[side].label}
          </span>
        ))}
        {showBoosted && (
          <span className="flex items-center gap-1.5">
            <Dot className={BOOSTED} />
            +1
          </span>
        )}
        <span className="flex items-center gap-1.5">
          <Diamond />
          Its Speed now
        </span>
        <span className="basis-full">
          Marks on each bar: no Speed EVs, full Speed EVs (252), and full EVs with a Speed nature
          (252+).
        </span>
      </figcaption>
    </figure>
  );
}

function Bar({
  marks,
  color,
  left,
}: {
  marks: SpeedMarks;
  color: string;
  left: (speed: number) => string;
}) {
  return (
    <>
      <div
        className={`absolute top-1/2 h-0.5 -translate-y-1/2 ${color}`}
        style={{ left: left(marks[0]), right: `calc(100% - ${left(marks[2])})` }}
      />
      {marks.map((speed, i) => (
        <div
          key={i}
          className={`absolute top-1/2 w-0.5 -translate-1/2 rounded-full ${MARK_HEIGHTS[i]} ${color}`}
          style={{ left: left(speed) }}
        />
      ))}
    </>
  );
}

function Dot({ className }: { className: string }) {
  return <span className={`size-2 shrink-0 rounded-full ${className}`} />;
}

function Diamond({ className = "", left }: { className?: string; left?: string }) {
  return <span className={`size-2.5 rotate-45 bg-foreground ${className}`} style={{ left }} />;
}
