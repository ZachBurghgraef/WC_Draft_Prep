"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { STATS } from "@/lib/season/mon-search";
import { Sprite } from "@/components/sprite";
import { TypeBadge } from "@/components/type-badge";
import type { BaseStats } from "@/lib/dex";
import type { CoverageChange } from "@/lib/planner/compare";
import type { KeyMoves } from "@/lib/planner/key-moves";
import type { DraftMon } from "@/lib/season/types";
import { compareMoves } from "./actions";
import { BOXES, Delta } from "./delta";

/** One of the two Pokémon, and the team with it. */
export type Side = {
  mon: DraftMon;
  /** undefined if the site's data doesn't have it yet. */
  stats: BaseStats | undefined;
  /** null before there's a Season. */
  pointsLeft: number | null;
  /** It costs its captain price here. */
  captain?: boolean;
  /** Why it can't be on this team. */
  refused?: string;
};

type Props = {
  from: Side;
  to: Side;
  /** What the team takes differently with `to` in the place of `from`. */
  coverage: readonly CoverageChange[];
  formatId: string;
};

/** Two Pokémon side by side. Under the first, in red, is what going to the second loses, and under
 * the second, in green, what it gains. */
export function Comparison({ from, to, coverage, formatId }: Props) {
  const against = (verdict: CoverageChange["verdict"]) =>
    coverage
      .filter((c) => c.verdict === verdict)
      .map((c) => <TypeChange key={c.type} change={c} />);
  const mixed = against("mixed");
  return (
    <div className="space-y-5 text-sm">
      <div className="grid grid-cols-2 gap-3">
        <Face side={from} way="out" />
        <Face side={to} way="in" />
      </div>
      {from.pointsLeft !== null && to.pointsLeft !== null && (
        <p className="text-center text-base tabular-nums">
          <span className="text-sm text-muted">Points left </span>
          {from.pointsLeft} → {to.pointsLeft} <Delta change={to.pointsLeft - from.pointsLeft} />
        </p>
      )}
      {from.stats && to.stats && <Stats from={from.stats} to={to.stats} />}
      <Trade title="Team typing" lost={against("worse")} gained={against("better")} />
      {mixed.length > 0 && (
        <ul aria-label="Mixed typing" className="flex flex-wrap justify-center gap-1.5">
          {mixed}
        </ul>
      )}
      <Moves
        key={`${from.mon.id} ${to.mon.id}`}
        ids={[from.mon.id, to.mon.id]}
        formatId={formatId}
      />
    </div>
  );
}

function Stats({ from, to }: { from: BaseStats; to: BaseStats }) {
  const total = (stats: BaseStats) => STATS.reduce((sum, { id }) => sum + stats[id], 0);
  return (
    <ul aria-label="Base stats" className="space-y-1">
      {STATS.map(({ id, label, name }) => (
        <Stat key={id} label={label} name={name} from={from[id]} to={to[id]} />
      ))}
      <Stat label="Total" name="Total" from={total(from)} to={total(to)} most={MOST_TOTAL} />
    </ul>
  );
}

/** What is lost on the left in red, and gained on the right in green. */
function Trade({ title, lost, gained }: { title: string; lost: ReactNode[]; gained: ReactNode[] }) {
  const sides = [
    { name: "Worse", items: lost, box: "border-bad/40 bg-bad/10" },
    { name: "Better", items: gained, box: "border-good/40 bg-good/10" },
  ];
  return (
    <section className="space-y-1.5">
      <h3 className="text-center text-xs text-muted">{title}</h3>
      <div className="grid grid-cols-2 gap-3">
        {sides.map(({ name, items, box }) => (
          <ul
            key={name}
            aria-label={`${title}: ${name.toLowerCase()}`}
            className={`flex min-h-10 flex-wrap content-start gap-1.5 rounded-card border p-2 ${box}`}
          >
            {items}
          </ul>
        ))}
      </div>
    </section>
  );
}

/** A type the team takes differently. How is said on hover, and to screen readers. */
function TypeChange({ change: { type, before, after } }: { change: CoverageChange }) {
  const words = (["weak", "resist", "immune"] as const)
    .filter((kind) => after[kind] !== before[kind])
    .map((kind) => `${after[kind]} ${kind}, was ${before[kind]}`)
    .join("; ");
  return (
    <li title={`${type}: ${words}`}>
      <TypeBadge type={type} className="w-11 py-0.5 text-xs" />
      <span className="sr-only">
        {type}: {words}
      </span>
    </li>
  );
}

function Face({ side: { mon, captain, refused }, way }: { side: Side; way: "in" | "out" }) {
  const { points, teraPoints, banned } = mon;
  return (
    <div
      className={`flex flex-col items-center gap-1 rounded-card border p-2 text-center ${BOXES[way]}`}
    >
      <Sprite id={mon.sprite} size={80} />
      <span className="text-base font-semibold">{mon.name}</span>
      <span className="flex gap-1">
        {mon.types.map((t) => (
          <TypeBadge key={t} type={t} className="w-10 text-xs" />
        ))}
      </span>
      {(banned || points !== null) && (
        <span className="text-xs tabular-nums">
          {banned ? "Banned" : `${points} points`}
          {!banned && teraPoints !== null && ` · Tera ${teraPoints}`}
        </span>
      )}
      {captain && <span className="text-xs text-accent">Tera Captain</span>}
      {refused && <span className="text-xs text-bad">Not allowed: {refused}</span>}
    </div>
  );
}

/** The highest base stat there is, and a total that only a few legendaries pass. */
const MOST = 255;
const MOST_TOTAL = 720;

/** Two bars that grow away from the stat's name. The second is green if it's higher. */
function Stat({
  label,
  name,
  from,
  to,
  most = MOST,
}: {
  label: string;
  name: string;
  from: number;
  to: number;
  most?: number;
}) {
  const fill = to > from ? "bg-good" : to < from ? "bg-bad" : "bg-muted/60";
  const width = (value: number) => ({ width: `${Math.min(100, (value / most) * 100)}%` });
  return (
    <li className="grid grid-cols-[2rem_1fr_2rem_2.5rem_2rem_1fr_2rem] items-center gap-1 text-xs">
      <span aria-hidden />
      <span
        aria-hidden
        className="flex h-3 justify-end overflow-hidden rounded-control bg-surface-2"
      >
        <span className="rounded-control bg-muted/60" style={width(from)} />
      </span>
      <span className="text-right tabular-nums">{from}</span>
      <abbr title={name} className="text-center text-muted no-underline">
        {label}
      </abbr>
      <span className="tabular-nums">{to}</span>
      <span aria-hidden className="flex h-3 overflow-hidden rounded-control bg-surface-2">
        <span className={`rounded-control ${fill}`} style={width(to)} />
      </span>
      <span className="text-right">
        <Delta change={to - from} />
      </span>
    </li>
  );
}

/** The key moves lost and gained. Fetched, because every Pokémon's moves are a lot. */
function Moves({ ids: [from, to], formatId }: { ids: [string, string]; formatId: string }) {
  const [moves, setMoves] = useState<KeyMoves[] | "failed" | null>(null);
  useEffect(() => {
    let shown = true;
    compareMoves(formatId, from, to).then(
      (found) => shown && setMoves(found ?? "failed"),
      () => shown && setMoves("failed"),
    );
    return () => {
      shown = false;
    };
  }, [formatId, from, to]);

  if (moves === null || moves === "failed") {
    return (
      <p className="text-center text-xs text-muted">
        {moves ? "Couldn't load the moves. Choose again to retry." : "Loading moves…"}
      </p>
    );
  }
  // A move can do two jobs, but it's one thing to gain or lose.
  const chips = (side: "first" | "second") => {
    const jobs = new Map<string, string[]>();
    for (const group of moves) {
      for (const name of group[side]) jobs.set(name, [...(jobs.get(name) ?? []), group.title]);
    }
    return [...jobs].map(([name, titles]) => (
      <li
        key={name}
        title={titles.join(", ")}
        className="rounded-control bg-surface px-1.5 py-0.5 text-xs"
      >
        {name}
      </li>
    ));
  };
  const kept = [...new Set(moves.flatMap((group) => group.both))];
  return (
    <div className="space-y-2">
      <Trade title="Key moves" lost={chips("first")} gained={chips("second")} />
      {kept.length > 0 && (
        <details className="text-xs text-muted">
          <summary className="cursor-pointer text-center">{kept.length} moves both get</summary>
          <p className="mt-1 text-center">{kept.join(", ")}</p>
        </details>
      )}
    </div>
  );
}

/** The comparison over half the screen: the right half, or the bottom of a phone. */
export function ComparisonDialog({
  onClose,
  children,
  ...comparison
}: Props & {
  onClose: () => void;
  /** What to do about it, kept in view at the bottom. */
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const { from, to } = comparison;
  return (
    <dialog
      ref={dialog}
      aria-label={`${from.mon.name} compared with ${to.mon.name}`}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialog.current) dialog.current.close(); // the page behind it
      }}
      className="fixed inset-x-0 top-auto bottom-0 m-0 h-[75dvh] max-h-none w-full max-w-none border-t border-border bg-background text-foreground backdrop:bg-scrim/50 lg:inset-y-0 lg:right-0 lg:left-auto lg:h-dvh lg:w-1/2 lg:border-t-0 lg:border-l"
    >
      <div className="flex h-full flex-col">
        <div className="flex justify-end px-2 pt-2">
          <button
            type="button"
            aria-label="Close the comparison"
            onClick={() => dialog.current?.close()}
            className="h-10 w-10 text-xl text-muted hover:text-foreground"
          >
            ×
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 lg:px-8">
          <Comparison {...comparison} />
        </div>
        <div className="flex flex-wrap items-center gap-3 border-t border-border bg-surface-2 p-3 text-sm">
          {children}
        </div>
      </div>
    </dialog>
  );
}
