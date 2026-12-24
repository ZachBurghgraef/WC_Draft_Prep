"use client";

import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import {
  boostedSpeed,
  speedMarks,
  spreadsFor,
  type SpeedMarks,
  type SpeedRow,
  type SpeedSpread,
} from "@/lib/speed";

/**
 * How fast each Pokémon can be, as a bar with marks at 0, 252 and 252+ Speed EVs, so overlaps are
 * easy to see. The design is in `.scratch/matchup-prep/spec.md` (Speed tiers). Put it on a
 * `bg-surface` card.
 */

const SIDES = {
  you: { label: "Your Roster", color: "bg-you" },
  opponent: { label: "Opponent", color: "bg-opponent" },
} as const;

const BOOSTS = [0, 1, 2, 3, 4, 5, 6];
const MARK_HEIGHTS = ["h-3", "h-4", "h-6"] as const;
/** A click this close to one of the Pokémon's marks means that mark. */
const MARK_REACH_PX = 6;

/** Name beside the bar. With the boost menu, a narrow chart puts both above the bar instead. */
const COLUMNS = {
  plain: "grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-x-3 @lg:grid-cols-[9rem_1fr]",
  withMenu: "grid grid-cols-1 items-center gap-x-4 @lg:grid-cols-[9rem_minmax(0,1fr)_4.5rem]",
} as const;
const BAR_COLUMN = {
  plain: "col-start-2",
  withMenu: "col-start-1 @lg:col-start-2",
} as const;

type Props = {
  rows: readonly SpeedRow[];
  /** Show each Pokémon at +1 Speed too, in green. */
  showPlusOne?: boolean;
  /** Give each Pokémon its own menu of Speed boosts. */
  boostMenu?: boolean;
  /** Where the vertical line rests until the pointer moves it. */
  line?: number;
  /** Lets a Coach click one of their own Pokémon at a speed to assign it. */
  onAssign?: (row: SpeedRow, spread: SpeedSpread) => void;
};

const keyOf = (row: SpeedRow) => `${row.side} ${row.name}`;

export function SpeedChart({ rows, showPlusOne = true, boostMenu = true, line, onAssign }: Props) {
  const [pointer, setPointer] = useState<number>();
  const [boosts, setBoosts] = useState<Readonly<Record<string, number>>>({});
  const [assigning, setAssigning] = useState<{ key: string; speed: number }>();
  const [explained, setExplained] = useState<string>();
  const plot = useRef<HTMLDivElement>(null);

  const layout = boostMenu ? "withMenu" : "plain";
  const columns = COLUMNS[layout];
  const barColumn = BAR_COLUMN[layout];

  // Fastest first by unboosted 252+, so choosing a boost never makes a row jump.
  const drawn = rows
    .toSorted((a, b) => speedMarks(b)[2] - speedMarks(a)[2])
    .map((row) => {
      const key = keyOf(row);
      const boost = boosts[key] ?? 0;
      return {
        key,
        row,
        boost,
        normal: speedMarks(row, boost),
        plusOne: showPlusOne ? speedMarks(row, boost, true) : undefined,
        current: row.current && boostedSpeed(row.current.speed, boost, row.current.scarf),
      };
    });

  const { low, high, ticks } = axis(
    drawn.flatMap(({ normal, plusOne = [], current = [] }) =>
      [...normal, ...plusOne].concat(current),
    ),
  );
  const left = (speed: number) => `${((speed - low) / (high - low)) * 100}%`;
  const at = assigning?.speed ?? pointer ?? line;

  const speedUnder = (clientX: number) => {
    const box = plot.current?.getBoundingClientRect();
    if (!box) return low;
    const across = Math.min(1, Math.max(0, (clientX - box.left) / box.width));
    return Math.round(low + across * (high - low));
  };
  const follow = (event: PointerEvent) => setPointer(speedUnder(event.clientX));

  const clickBar = (event: MouseEvent, key: string, marks: readonly number[]) => {
    const speed = speedUnder(event.clientX);
    const reach = (MARK_REACH_PX * (high - low)) / (plot.current?.clientWidth ?? 1);
    const nearest = marks.toSorted((a, b) => Math.abs(a - speed) - Math.abs(b - speed))[0];
    const onMark = nearest !== undefined && Math.abs(nearest - speed) <= reach;
    setAssigning({ key, speed: onMark ? nearest : speed });
  };

  const explainedRow = drawn.find(({ key }) => key === (assigning?.key ?? explained));

  return (
    <figure className="@container isolate space-y-3 text-xs">
      <Legend rows={rows} showPlusOne={showPlusOne} />
      <div
        className="relative touch-pan-y pt-7 pb-6"
        onPointerDown={follow}
        onPointerMove={follow}
        onPointerLeave={(event) => {
          // A finger leaves the screen when it lifts; its line stays to be read.
          if (event.pointerType === "mouse") setPointer(undefined);
        }}
      >
        <div className={`${columns} pointer-events-none absolute inset-0`} aria-hidden>
          <div ref={plot} className={`${barColumn} relative h-full`}>
            {ticks.map((t) => (
              <div key={t} className="absolute inset-y-0" style={{ left: left(t) }}>
                <div className="absolute top-7 bottom-6 w-px bg-border" />
                <span className="absolute bottom-0 -translate-x-1/2 text-muted tabular-nums">
                  {t}
                </span>
              </div>
            ))}
          </div>
        </div>
        <ul>
          {drawn.map(({ key, row, boost, normal, plusOne, current }) => {
            const assignable = onAssign !== undefined && row.side === "you";
            return (
              <li
                key={key}
                className={`${columns} py-1 @lg:py-0`}
                onPointerEnter={() => setExplained(key)}
                onPointerDown={() => setExplained(key)}
              >
                <div
                  className={`flex min-w-0 items-center gap-2 text-sm ${
                    // Above the bar, so keep the vertical lines from running through the text.
                    boostMenu ? "relative z-10 bg-surface @lg:static @lg:bg-transparent" : ""
                  }`}
                >
                  <Dot className={SIDES[row.side].color} />
                  {assignable ? (
                    <button
                      type="button"
                      className="truncate text-left hover:underline"
                      aria-haspopup="dialog"
                      title={`Assign a Speed to ${row.name}`}
                      onFocus={() => setExplained(key)}
                      onClick={() => setAssigning({ key, speed: current ?? normal[2] })}
                    >
                      {row.name}
                    </button>
                  ) : (
                    <span className="truncate">{row.name}</span>
                  )}
                  <span className="sr-only">
                    {`${SIDES[row.side].label}. ${describe(normal, plusOne, current)}`}
                  </span>
                  {boostMenu && (
                    <span className="ml-auto @lg:hidden">
                      <BoostMenu name={row.name} boost={boost} onChange={chooseBoost(key)} />
                    </span>
                  )}
                </div>
                <div className={`${barColumn} relative h-9`}>
                  <div
                    className={`absolute inset-0 ${assignable ? "cursor-pointer" : ""}`}
                    data-testid={`speed-bar ${key}`}
                    aria-hidden
                    onClick={
                      assignable
                        ? (event) => clickBar(event, key, [...normal, ...(plusOne ?? [])])
                        : undefined
                    }
                  >
                    {plusOne && <Bar marks={plusOne} color="bg-plus-one" left={left} />}
                    <Bar marks={normal} color={SIDES[row.side].color} left={left} />
                    {current !== undefined && (
                      <Diamond className="absolute top-1/2 -translate-1/2" left={left(current)} />
                    )}
                  </div>
                  {onAssign && assigning?.key === key && (
                    <AssignSpeed
                      row={row}
                      boost={boost}
                      speed={assigning.speed}
                      left={left(assigning.speed)}
                      onSpeed={(speed) => setAssigning({ key, speed })}
                      onAssign={(spread) => onAssign(row, spread)}
                      onClose={() => setAssigning(undefined)}
                    />
                  )}
                </div>
                {boostMenu && (
                  <span className="hidden @lg:block">
                    <BoostMenu name={row.name} boost={boost} onChange={chooseBoost(key)} />
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        <div className={`${columns} pointer-events-none absolute inset-0`} aria-hidden>
          <div className={`${barColumn} relative h-full`}>
            {at !== undefined && at >= low && at <= high && (
              <div
                className="absolute top-6 bottom-6 w-px bg-foreground/80"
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
      <figcaption className="min-h-8 text-muted">
        {explainedRow ? (
          <>
            <span className="text-foreground">{explainedRow.row.name}</span>
            {explainedRow.boost > 0 && ` at +${explainedRow.boost}`}
            {": "}
            {describe(explainedRow.normal, explainedRow.plusOne, explainedRow.current)}
          </>
        ) : (
          "Point at a Pokémon, or tap it, to read its speeds."
        )}
      </figcaption>
    </figure>
  );

  function chooseBoost(key: string) {
    return (boost: number) => setBoosts((all) => ({ ...all, [key]: boost }));
  }
}

/** A scale with round ends and at most eight or so ticks. */
function axis(speeds: readonly number[]) {
  const min = Math.min(...speeds);
  const max = Math.max(...speeds);
  const tick = [25, 50, 100, 200, 250, 500].find((t) => (max - min) / t <= 7) ?? 1000;
  // Half a tick of room keeps the end marks and labels inside the chart.
  const low = Math.floor((min * 2) / tick - 0.2) * (tick / 2);
  const high = Math.ceil((max * 2) / tick + 0.2) * (tick / 2);
  const ticks: number[] = [];
  for (let t = Math.ceil(low / tick) * tick; t <= high; t += tick) ticks.push(t);
  return { low, high, ticks };
}

function describe(normal: SpeedMarks, plusOne?: SpeedMarks, current?: number) {
  const range = `${normal[0]} Speed with no Speed EVs, ${normal[1]} with 252, ${normal[2]} with 252 and a Speed-raising nature.`;
  const faster = plusOne ? ` One more boost or a Choice Scarf: ${plusOne.join(", ")}.` : "";
  return range + faster + (current === undefined ? "" : ` Its Speed now: ${current}.`);
}

function Legend({ rows, showPlusOne }: { rows: readonly SpeedRow[]; showPlusOne: boolean }) {
  return (
    <div className="space-y-2 text-muted">
      <ul className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {(["you", "opponent"] as const).map((side) => (
          <li key={side} className="flex items-center gap-1.5">
            <Dot className={SIDES[side].color} />
            {SIDES[side].label}
          </li>
        ))}
        {showPlusOne && (
          <li className="flex items-center gap-1.5">
            <Dot className="bg-plus-one" />
            +1
          </li>
        )}
        {rows.some((row) => row.current) && (
          <li className="flex items-center gap-1.5">
            <Diamond />
            Its Speed now
          </li>
        )}
      </ul>
      <p>
        Marks on each bar, left to right: <b className="text-foreground">0</b> no Speed EVs,{" "}
        <b className="text-foreground">252</b> full Speed EVs,{" "}
        <b className="text-foreground">252+</b> full Speed EVs and a Speed-raising nature.
      </p>
    </div>
  );
}

function BoostMenu({
  name,
  boost,
  onChange,
}: {
  name: string;
  boost: number;
  onChange: (boost: number) => void;
}) {
  return (
    <select
      aria-label={`Speed boost for ${name}`}
      value={boost}
      onChange={(event) => onChange(Number(event.target.value))}
      className={`w-18 rounded-md border border-border px-1.5 py-1 scheme-dark ${
        boost ? "bg-foreground text-background" : "bg-surface-2 text-muted"
      }`}
    >
      {BOOSTS.map((b) => (
        <option key={b} value={b} className="bg-surface-2 text-foreground">
          {b ? `+${b}` : "None"}
        </option>
      ))}
    </select>
  );
}

function AssignSpeed({
  row,
  boost,
  speed,
  left,
  onSpeed,
  onAssign,
  onClose,
}: {
  row: SpeedRow;
  boost: number;
  speed: number;
  left: string;
  onSpeed: (speed: number) => void;
  onAssign: (spread: SpeedSpread) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDivElement>(null);
  // Typed text is kept apart from the speed, so the field can be empty while typing.
  const [text, setText] = useState(String(speed));
  const spreads = spreadsFor(row, speed, boost);
  const [slowest, , fastest] = speedMarks(row, boost);
  const [scarfSlowest, , scarfFastest] = speedMarks(row, boost, true);

  useEffect(() => {
    const before = document.activeElement;
    dialog.current?.focus();
    return () => {
      if (before instanceof HTMLElement) before.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const outside = (event: globalThis.PointerEvent) => {
      if (event.target instanceof Node && !dialog.current?.contains(event.target)) onClose();
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [onClose]);

  return (
    <div
      ref={dialog}
      role="dialog"
      aria-label={`Assign a Speed to ${row.name}`}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
      className="absolute top-full z-20 w-64 space-y-2 rounded-md border border-border bg-surface-2 p-3 text-sm shadow-xl outline-none"
      style={{ left: `clamp(0px, calc(${left} - 8rem), calc(100% - 16rem))` }}
    >
      <label className="flex items-center justify-between gap-2">
        Speed to reach
        <input
          type="number"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            if (event.target.value) onSpeed(Math.round(event.target.valueAsNumber));
          }}
          className="w-20 rounded-md border border-border bg-surface px-2 py-1 text-right tabular-nums scheme-dark"
        />
      </label>
      {spreads.length === 0 && (
        <p className="text-xs text-muted">
          {row.name} reaches {slowest} to {fastest}, or {scarfSlowest} to {scarfFastest} with a
          Choice Scarf.
        </p>
      )}
      {spreads.length > 1 && <p className="text-xs text-muted">With or without a Choice Scarf?</p>}
      {spreads.map((spread) => (
        <button
          key={String(spread.scarf)}
          type="button"
          onClick={() => {
            onAssign(spread);
            onClose();
          }}
          className="block w-full rounded-md border border-border px-3 py-2 text-left hover:border-accent/60"
        >
          <span className="block">
            Assign {spread.speed}
            {spread.scarf && " with Choice Scarf"}
          </span>
          <span className="block text-xs text-muted">
            {spread.evs} Speed EVs, {spread.nature === "raising" ? "Speed-raising" : "neutral"}{" "}
            nature
            {!spread.scarf && row.current?.scarf && ", takes off its Choice Scarf"}
          </span>
        </button>
      ))}
    </div>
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
  return (
    <span
      className={`size-2.5 rotate-45 bg-foreground ring-2 ring-surface ${className}`}
      style={{ left }}
    />
  );
}
