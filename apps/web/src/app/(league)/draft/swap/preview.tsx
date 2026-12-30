"use client";

import { useState, type ReactNode } from "react";
import { STATS } from "@/lib/season/mon-search";
import { TypeBadge } from "@/components/type-badge";
import { teamCoverage, type TypeChart, type TypeCounts } from "@/lib/coverage";
import type { BaseStats } from "@/lib/dex";
import { verdictOf, type Verdict } from "@/lib/planner/compare";
import type { DraftRules, Roster } from "@/lib/season/draft-rules";
import type { DraftMon } from "@/lib/season/types";
import { Delta, SwapSprite } from "./delta";
import { PointedAt } from "./pointed-at";

/** Keeps a bar in view that shows what a trade would change: for the Free Agent being pointed at,
 * or else the one chosen. It holds what is pointed at itself, so the board isn't drawn again. */
export function TradePreview({
  roster,
  drop,
  add,
  rules,
  types,
  chart,
  stats,
  board,
  children,
}: {
  roster: Roster;
  drop?: DraftMon;
  add?: DraftMon;
  rules: DraftRules;
  types: readonly string[];
  chart: TypeChart;
  stats: Record<string, BaseStats>;
  /** The page's lists, one of them the draft board to point at. */
  board: ReactNode;
  children: ReactNode;
}) {
  const [pointed, setPointed] = useState<DraftMon | null>(null);
  const isMine = pointed !== null && roster.mons.some((m) => m.id === pointed.id);
  const next = pointed && !isMine ? pointed : add;
  const kept = drop && rules.dropping(roster, drop.id);
  const after = kept && next ? { ...kept, mons: [...kept.mons, next] } : null;

  const now = teamCoverage(chart, types, roster.mons);
  const then = teamCoverage(chart, types, (after ?? roster).mons);
  const [left, leftThen] = [roster, after ?? roster].map((r) => rules.tally(r).pointsLeft ?? 0) as [
    number,
    number,
  ];
  const [dropStats, nextStats] = [drop, next].map((mon) => mon && stats[mon.id]);
  return (
    <PointedAt value={setPointed}>
      {board}
      <section
        aria-label="What the trade changes"
        className="card sticky bottom-4 z-10 space-y-2 bg-surface-2 p-3 text-sm"
      >
        <div className="flex min-h-12 flex-wrap items-center gap-x-4 gap-y-1">
          {drop && (
            <span className="flex items-center gap-2">
              <SwapSprite id={drop.sprite} side="out" size={48} />
              {next ? (
                <>
                  <SwapSprite id={next.sprite} side="in" size={48} />
                  <span className="font-medium">
                    <span className="sr-only">{drop.name} for </span>
                    {next.name}
                  </span>
                </>
              ) : (
                <span className="font-medium">{drop.name}</span>
              )}
            </span>
          )}
          <span>
            <span className="text-muted">Points left </span>
            <span className="tabular-nums">{leftThen}</span> <Delta change={leftThen - left} />
          </span>
          {dropStats && nextStats && (
            <ul aria-label="Base stats" className="hidden gap-x-3 text-xs sm:flex">
              {STATS.map(({ id, label }) => {
                const to = nextStats[id];
                return (
                  <li key={id}>
                    <span className="text-muted">{label}</span>{" "}
                    <span className="tabular-nums">{to}</span> <Delta change={to - dropStats[id]} />
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <ul
          aria-label="Your team against each type"
          className="hidden grid-cols-9 gap-1 text-xs sm:grid"
        >
          {then.map((counts, i) => (
            <TypeCell
              key={counts.type}
              counts={counts}
              verdict={verdictOf(now[i] ?? counts, counts)}
            />
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-3">{children}</div>
      </section>
    </PointedAt>
  );
}

const CELLS = {
  better: "bg-good/30 ring-1 ring-good",
  worse: "bg-bad/30 ring-1 ring-bad",
  mixed: "bg-accent/20 ring-1 ring-accent",
  same: "bg-surface",
};

/** A type with a red dot for each teammate weak to it, and a green one for each that resists it or
 * is immune. The box turns green or red when the trade changes it. */
function TypeCell({ counts, verdict }: { counts: TypeCounts; verdict: Verdict }) {
  const { type, weak, resist, immune } = counts;
  const words = `${type}: ${weak} weak, ${resist} resist, ${immune} immune`;
  return (
    <li
      title={words}
      className={`flex items-center gap-1.5 rounded-control px-1 py-1 ${CELLS[verdict]}`}
    >
      <span className="sr-only">
        {words}
        {verdict !== "same" && `, ${verdict}`}
      </span>
      <span aria-hidden className="contents">
        <TypeBadge type={type} className="w-8 shrink-0 text-[0.6rem]" />
        <span className="space-y-0.5">
          <Dots count={weak} color="bg-bad" />
          <Dots count={resist + immune} color="bg-good" />
        </span>
        <span className="ml-auto font-bold">
          {verdict === "better" ? "▲" : verdict === "worse" ? "▼" : ""}
        </span>
      </span>
    </li>
  );
}

const Dots = ({ count, color }: { count: number; color: string }) => (
  <span className="flex h-1.5 gap-0.5">
    {Array.from({ length: count }, (_, i) => (
      <span key={i} className={`size-1.5 rounded-full ${color}`} />
    ))}
  </span>
);
