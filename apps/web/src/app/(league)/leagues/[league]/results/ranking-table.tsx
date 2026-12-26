"use client";

import { useState } from "react";
import { Sprite } from "@/components/sprite";
import { signed } from "@/lib/season/schedule";

const SHOWN = 10;

export interface RankingColumn {
  head: string;
  percent?: boolean;
  /** Shown as +3 or −2. */
  signed?: boolean;
  /** Its best is the lowest, like a place. */
  lowFirst?: boolean;
}

export interface RankingRow {
  key: string;
  name: string;
  sprite: string;
  coach: string;
  /** One for each column. */
  numbers: number[];
}

/** Pokémon by one number, best first. Choosing another column's heading ranks them by that. */
export function RankingTable({
  label,
  columns,
  opensOn,
  rows,
}: {
  label: string;
  columns: RankingColumn[];
  /** The column that `rows` are already in order of. */
  opensOn: number;
  rows: RankingRow[];
}) {
  const [by, setBy] = useState(opensOn);
  const [all, setAll] = useState(false);
  if (rows.length === 0) return <p className="text-sm text-muted">Nobody has any yet.</p>;
  const best = columns[by]?.lowFirst ? 1 : -1;
  const ranked =
    by === opensOn
      ? rows
      : rows.toSorted((a, b) => best * ((a.numbers[by] ?? 0) - (b.numbers[by] ?? 0)));
  return (
    <div className="space-y-2 text-sm">
      <div className="overflow-x-auto">
        <table aria-label={label} className="w-full text-left">
          <thead className="text-muted">
            <tr>
              <th scope="col" className="py-1 font-normal">
                Pokémon
              </th>
              <th scope="col" className="py-1 pl-4 font-normal">
                Coach
              </th>
              {columns.map(({ head, lowFirst }, i) => (
                <th
                  key={head}
                  scope="col"
                  aria-sort={i === by ? (lowFirst ? "ascending" : "descending") : undefined}
                  className="py-1 pl-4 text-right font-normal"
                >
                  <button
                    type="button"
                    onClick={() => setBy(i)}
                    className={`cursor-pointer hover:underline ${i === by ? "font-semibold text-accent" : ""}`}
                  >
                    {head}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(all ? ranked : ranked.slice(0, SHOWN)).map((row) => (
              <tr key={row.key} className="border-t border-border">
                <th scope="row" className="flex items-center gap-2 py-1 font-medium">
                  <Sprite id={row.sprite} size={34} />
                  {row.name}
                </th>
                <td className="py-1.5 pl-4">{row.coach}</td>
                {columns.map((column, i) => (
                  <td
                    key={column.head}
                    className={`py-1.5 pl-4 text-right tabular-nums ${i === by ? "font-semibold" : ""}`}
                  >
                    {shownAs(row.numbers[i] ?? 0, column)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > SHOWN && (
        <button type="button" onClick={() => setAll(!all)} className="text-accent underline">
          {all ? `Only the top ${SHOWN}` : `All ${rows.length} Pokémon`}
        </button>
      )}
    </div>
  );
}

function shownAs(number: number, column: RankingColumn): string {
  if (column.signed) return signed(number);
  if (column.percent) return `${number}%`;
  return Number.isInteger(number) ? String(number) : number.toFixed(1);
}
