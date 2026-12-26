"use client";

import { useState } from "react";
import { Sprite } from "@/components/sprite";
import { BOTH_SIDES, SIDES, SideLabel, type Side } from "@/components/team-label";
import type { StatId } from "@/lib/format";
import { averageStats, sortByStat, statLevel, type StatSort } from "@/lib/prep/base-stats";
import { SectionHeading } from "../section-heading";

type Pokemon = { name: string; sprite: string; baseStats: Readonly<Record<StatId, number>> };

export const STATS: readonly { id: StatId; label: string; name: string }[] = [
  { id: "hp", label: "HP", name: "HP" },
  { id: "atk", label: "Atk", name: "Attack" },
  { id: "def", label: "Def", name: "Defense" },
  { id: "spa", label: "SpA", name: "Special Attack" },
  { id: "spd", label: "SpD", name: "Special Defense" },
  { id: "spe", label: "Spe", name: "Speed" },
];

const LEVELS = {
  elite: "border-[#4e722d] bg-[#2c451d] text-[#d8ff98]",
  high: "border-[#28605d] bg-[#173e3c] text-[#a8eee7]",
  mid: "border-[#6a5227] bg-[#46371d] text-[#ffe0a0]",
  low: "border-[#74303b] bg-[#4a2028] text-[#ffbec4]",
};

const SORTED = { you: "bg-you/25", opponent: "bg-opponent/25" };

/** Both Rosters' base stats, side by side. Each table sorts on its own. */
export function BaseStats(teams: Record<Side, readonly Pokemon[]>) {
  const [highlight, setHighlight] = useState(false);
  return (
    <section>
      <SectionHeading eyebrow="By the numbers" title="Base stats">
        <p className="text-right">Click a stat to sort by it</p>
        <label
          className="mt-1 flex cursor-pointer items-center gap-2 font-bold tracking-wider uppercase"
          title="Green is 120 or more, teal 95 or more, yellow 70 or more, and red is below 70"
        >
          Highlight stats
          <input
            type="checkbox"
            role="switch"
            checked={highlight}
            onChange={(e) => {
              setHighlight(e.target.checked);
            }}
            className="peer sr-only"
          />
          <span
            aria-hidden
            className="h-4.5 w-8.5 rounded-full border border-border bg-surface-2 p-0.5 peer-checked:border-accent peer-checked:bg-accent/30 peer-focus-visible:outline-2 after:block after:size-3 after:rounded-full after:bg-muted peer-checked:after:translate-x-4 peer-checked:after:bg-accent"
          />
        </label>
      </SectionHeading>
      <div className="grid gap-4 lg:grid-cols-2">
        {BOTH_SIDES.map((side) => (
          <StatTable key={side} side={side} pokemon={teams[side]} highlight={highlight} />
        ))}
      </div>
    </section>
  );
}

function StatTable({
  side,
  pokemon,
  highlight,
}: {
  side: Side;
  pokemon: readonly Pokemon[];
  highlight: boolean;
}) {
  const [sort, setSort] = useState<StatSort>({ stat: "spe", highestFirst: true });
  const average = averageStats(pokemon.map((p) => p.baseStats));
  const box = (value: number) => (
    <span
      className={`mx-auto block w-10 rounded border py-0.5 ${highlight ? LEVELS[statLevel(value)] : "border-border bg-surface-2"}`}
    >
      {value}
    </span>
  );
  return (
    <article
      className={`overflow-hidden rounded-xl border border-t-[3px] border-border bg-surface ${SIDES[side].edge}`}
    >
      <h3 className="border-b border-border bg-surface-2 px-4 py-2.5 text-sm font-bold">
        <SideLabel side={side} />
      </h3>
      <div className="overflow-x-auto p-2">
        <table
          aria-label={`${SIDES[side].label} base stats`}
          className="w-full border-collapse border border-border text-center font-mono text-xs"
        >
          <thead className="bg-surface-2 text-[0.7rem]">
            <tr className="h-8 border-b border-border">
              <th
                scope="col"
                className="border-r-2 border-border px-3 text-left font-medium text-muted"
              >
                Pokémon
              </th>
              {STATS.map(({ id, label, name }) => {
                const active = sort.stat === id;
                const order = sort.highestFirst ? "descending" : "ascending";
                return (
                  <th
                    key={id}
                    scope="col"
                    aria-sort={active ? order : undefined}
                    className="border-l border-border p-1 font-medium"
                  >
                    <button
                      type="button"
                      title={`Sort by ${name}`}
                      onClick={() => {
                        setSort({ stat: id, highestFirst: active ? !sort.highestFirst : true });
                      }}
                      className={`w-full rounded py-0.5 whitespace-nowrap ${active ? `${SORTED[side]} ${SIDES[side].text}` : "text-muted hover:text-foreground"}`}
                    >
                      {label}
                      {active && <span aria-hidden> {sort.highestFirst ? "↓" : "↑"}</span>}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {sortByStat(pokemon, sort).map(({ name, sprite, baseStats }) => (
              <tr key={name} className="h-10 border-b border-border">
                <th scope="row" className="border-r-2 border-border px-2">
                  <span className="flex items-center gap-2 font-sans font-bold whitespace-nowrap">
                    <Sprite id={sprite} size={34} />
                    {name}
                  </span>
                </th>
                {STATS.map(({ id }) => (
                  <td
                    key={id}
                    className={`border-l border-border ${sort.stat === id ? SORTED[side] : ""}`}
                  >
                    {box(baseStats[id])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t-2 border-border bg-surface-2">
            <tr className="h-11">
              <th
                scope="row"
                className={`border-r-2 border-border px-2 text-left font-sans text-[0.7rem] font-bold uppercase ${SIDES[side].text}`}
              >
                Team average
              </th>
              {STATS.map(({ id }) => (
                <td key={id} className="border-l border-border">
                  {box(average[id])}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
    </article>
  );
}
