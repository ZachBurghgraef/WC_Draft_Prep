"use client";

import { useState } from "react";
import { Sprite } from "@/components/sprite";
import { BOTH_SIDES, SIDES, type Side } from "@/components/team-label";
import type { TypeCell, TypeRow } from "@/lib/prep/type-gaps";
import { SectionHeading } from "../section-heading";

export type TypeChartData = {
  pokemon: readonly { name: string; sprite: string }[];
  rows: readonly TypeRow[];
};

/** Each type's short name and its color in the games. */
const TYPE_LOOKS: Record<string, { code: string; color: string } | undefined> = {
  Normal: { code: "NOR", color: "#9fa19f" },
  Fire: { code: "FIR", color: "#e62829" },
  Water: { code: "WTR", color: "#2980ef" },
  Electric: { code: "ELC", color: "#fac000" },
  Grass: { code: "GRS", color: "#3fa129" },
  Ice: { code: "ICE", color: "#3dcef3" },
  Fighting: { code: "FTG", color: "#ff8000" },
  Poison: { code: "PSN", color: "#9141cb" },
  Ground: { code: "GRD", color: "#915121" },
  Flying: { code: "FLY", color: "#81b9ef" },
  Psychic: { code: "PSY", color: "#ef4179" },
  Bug: { code: "BUG", color: "#91a119" },
  Rock: { code: "RCK", color: "#afa981" },
  Ghost: { code: "GHO", color: "#704170" },
  Dragon: { code: "DRG", color: "#5060e1" },
  Dark: { code: "DRK", color: "#624d4e" },
  Steel: { code: "STL", color: "#60a1b8" },
  Fairy: { code: "FRY", color: "#ef70ef" },
};

const WEAK = "bg-[#df6a72] text-[#210608]";
const VERY_WEAK = "bg-[#a90814] text-white ring-1 ring-[#ff7179] ring-inset";
const RESISTS = "bg-[#9bc78e] text-[#0c2009]";
const RESISTS_WELL = "bg-[#3c8a2c] text-white ring-1 ring-[#9bc28f] ring-inset";
const IMMUNE = "bg-black text-[#ffe0a0] ring-1 ring-border ring-inset";
const NEUTRAL = "bg-[#2b3037]";

const HEADER = "border border-border bg-surface-2 px-3 text-left";

function cellLook(multiplier: number) {
  if (multiplier === 0) return IMMUNE;
  if (multiplier === 1) return NEUTRAL;
  if (multiplier > 1) return multiplier >= 3 ? VERY_WEAK : WEAK;
  return multiplier <= 0.25 ? RESISTS_WELL : RESISTS;
}

const FRACTIONS: Record<number, string | undefined> = { 0.125: "1/8", 0.25: "1/4", 0.5: "1/2" };

function multiplierText(multiplier: number) {
  return FRACTIONS[multiplier] ?? String(multiplier);
}

function cellTitle(name: string, type: string, { multiplier, ability }: TypeCell) {
  const taken = `${name} takes ${multiplierText(multiplier)}× from ${type}`;
  return ability ? `${taken} with ${ability}` : taken;
}

const COUNTS = [
  { id: "weak", times: "2×", label: "Weak", color: "text-[#ff8d95]" },
  { id: "resist", times: "1/2×", label: "Resist", color: "text-[#a5dc95]" },
  { id: "immune", times: "0×", label: "Immune", color: "text-[#ffe0a0]" },
] as const;

function verdict({ gap }: TypeRow) {
  if (gap < 0) return { word: "SAFE", look: "bg-[#356f28] text-white" };
  if (gap > 0) return { word: "WEAK", look: "bg-[#8f1d28] text-white" };
  return { word: "EVEN", look: "bg-[#343a40] text-[#aeb6bf]" };
}

/** How every Pokémon on each Roster takes each attacking type. */
export function TypeCharts(charts: Record<Side, TypeChartData>) {
  return (
    <section>
      <SectionHeading eyebrow="Type matchup" title="Defensive type charts">
        Read down a type to see who can switch into it. Counts the best ability each Pokémon could
        have
      </SectionHeading>
      <div className="space-y-4">
        {BOTH_SIDES.map((side) => (
          <TypeChart key={side} side={side} {...charts[side]} />
        ))}
      </div>
    </section>
  );
}

function TypeChart({ side, pokemon, rows }: TypeChartData & { side: Side }) {
  const [showCounts, setShowCounts] = useState(true);
  return (
    <article
      className={`overflow-hidden rounded-xl border border-t-[3px] border-border bg-surface ${SIDES[side].edge}`}
    >
      <header className="flex items-center justify-between border-b border-border bg-surface-2 px-4 py-3">
        <h3 className={`text-base font-bold ${SIDES[side].text}`}>{SIDES[side].label}</h3>
        <p className="flex gap-2 font-mono text-[0.65rem] font-bold uppercase">
          <span className="rounded-md border border-[#df6a72] bg-[#742630] px-2.5 py-1.5">
            2× weak
          </span>
          <span className="rounded-md border border-[#6fae60] bg-[#2f6325] px-2.5 py-1.5">
            1/2× resist
          </span>
          <span className="rounded-md border border-[#aeb6bf] bg-black px-2.5 py-1.5">
            0× immune
          </span>
        </p>
      </header>
      <div className="overflow-x-auto p-2">
        <table
          aria-label={`How ${SIDES[side].label} takes each type`}
          className="w-full min-w-5xl table-fixed border-separate border-spacing-0.5 text-center font-mono text-sm"
        >
          <colgroup>
            <col className="w-44" />
          </colgroup>
          <thead>
            <tr>
              <th
                scope="col"
                className={`${HEADER} text-[0.65rem] font-medium text-muted uppercase`}
              >
                Pokémon
              </th>
              {rows.map(({ type }) => {
                const look = TYPE_LOOKS[type];
                return (
                  <th
                    key={type}
                    scope="col"
                    title={`${type} attacks`}
                    className="border border-border bg-surface-2 py-1.5"
                  >
                    <abbr
                      title={type}
                      className="mx-auto block w-10 rounded-md border border-white/25 py-1.5 text-[0.7rem] font-bold text-white no-underline [text-shadow:0_1px_2px_rgb(0_0_0/0.9)]"
                      style={{ backgroundColor: look?.color }}
                    >
                      {look?.code ?? type.slice(0, 3).toUpperCase()}
                    </abbr>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {pokemon.map(({ name, sprite }, i) => (
              <tr key={name} className="h-11">
                <th scope="row" className={HEADER}>
                  <span className="flex items-center gap-2 font-sans text-xs font-bold">
                    <Sprite id={sprite} size={34} />
                    {name}
                  </span>
                </th>
                {rows.map(({ type, cells }) => {
                  const cell = cells[i];
                  return (
                    cell && (
                      <td
                        key={type}
                        title={cellTitle(name, type, cell)}
                        className={cellLook(cell.multiplier)}
                      >
                        {cell.multiplier !== 1 && multiplierText(cell.multiplier)}
                      </td>
                    )
                  );
                })}
              </tr>
            ))}
          </tbody>
          <tfoot className="text-xs">
            <tr className="h-9">
              <th scope="row" className={HEADER}>
                <button
                  type="button"
                  aria-expanded={showCounts}
                  title={`${showCounts ? "Hide" : "Show"} the counts. Safe means more resist or are immune than are weak`}
                  onClick={() => {
                    setShowCounts(!showCounts);
                  }}
                  className="flex w-full items-center gap-2 font-medium uppercase"
                >
                  <span aria-hidden className={showCounts ? "" : "-rotate-90"}>
                    ▾
                  </span>
                  Overall
                </button>
              </th>
              {rows.map((row) => {
                const { word, look } = verdict(row);
                return (
                  <td
                    key={row.type}
                    title={`${row.type}: ${row.weak} weak, ${row.resist} resist, ${row.immune} immune`}
                    className={`text-[0.65rem] font-bold ${look}`}
                  >
                    {word}
                  </td>
                );
              })}
            </tr>
            {showCounts &&
              COUNTS.map(({ id, times, label, color }) => (
                <tr key={id} className="h-8">
                  <th scope="row" className={`${HEADER} font-medium`}>
                    <span className="inline-block w-10">{times}</span>
                    <span className="text-[0.65rem] uppercase">{label}</span>
                  </th>
                  {rows.map((row) => (
                    <td key={row.type} className={`border border-border bg-surface-2 ${color}`}>
                      {row[id]}
                    </td>
                  ))}
                </tr>
              ))}
          </tfoot>
        </table>
      </div>
    </article>
  );
}
