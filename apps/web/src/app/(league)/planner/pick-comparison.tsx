"use client";

import { useState } from "react";
import { Comparison } from "@/app/(league)/draft/swap/comparison";
import type { TypeChart } from "@/lib/coverage";
import type { BaseStats } from "@/lib/dex";
import { boardWith, coverageChanges, type Option } from "@/lib/planner/compare";
import type { DraftRules, Roster } from "@/lib/season/draft-rules";
import type { DraftMon } from "@/lib/season/types";

type Props = {
  mons: DraftMon[];
  board: Roster;
  rules: DraftRules;
  types: string[];
  chart: TypeChart;
  stats: Record<string, BaseStats>;
  formatId: string;
};

/** Two Pokémon side by side, and what the open board would be with each, without adding either. */
export function PickComparison({ mons, board, rules, types, chart, stats, formatId }: Props) {
  const [names, setNames] = useState<[string, string]>(["", ""]);
  const find = (name: string) =>
    mons.find((m) => m.name.toLowerCase() === name.trim().toLowerCase());
  const [first, second] = [find(names[0]), find(names[1])];
  const same = first !== undefined && first === second;
  const formes = first ? mons.filter((m) => m.species === first.species && m !== first) : [];

  const sides =
    first && second && !same
      ? ([boardWith(rules, board, first, second), boardWith(rules, board, second, first)] as const)
      : null;

  return (
    <section aria-label="Compare two Pokémon" className="space-y-3">
      <h2 className="font-medium">Compare two Pokémon</h2>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        {(["First", "Second"] as const).map((label, i) => (
          <input
            key={label}
            list="compare-pokemon"
            value={names[i]}
            onChange={(e) =>
              setNames(i === 0 ? [e.target.value, names[1]] : [names[0], e.target.value])
            }
            onFocus={(e) => e.target.select()}
            aria-label={`${label} Pokémon to compare`}
            placeholder={`${label} Pokémon`}
            className="rounded border border-border bg-surface px-3 py-1.5"
          />
        ))}
        <datalist id="compare-pokemon">
          {mons.map((m) => (
            <option key={m.id} value={m.name} />
          ))}
        </datalist>
        {first && formes.length > 0 && (
          <span className="flex flex-wrap items-center gap-2 text-muted">
            Other formes:
            {formes.map((m) => (
              <button
                key={m.id}
                type="button"
                aria-pressed={m === second}
                onClick={() => setNames([first.name, m.name])}
                className="rounded border border-border bg-surface px-2 py-1 text-foreground hover:bg-surface-2 aria-pressed:border-accent"
              >
                {m.name}
              </button>
            ))}
          </span>
        )}
      </div>
      {same && <p className="text-sm text-muted">Choose two different Pokémon.</p>}
      {first && second && sides && (
        <div className="max-w-2xl rounded-lg border border-border bg-background p-4">
          <Comparison
            from={{ mon: first, stats: stats[first.id]!, ...shown(sides[0]) }}
            to={{ mon: second, stats: stats[second.id]!, ...shown(sides[1]) }}
            coverage={coverageChanges(chart, types, sides[0].roster, sides[1].roster)}
            formatId={formatId}
          />
        </div>
      )}
    </section>
  );
}

const shown = ({ pointsLeft, captain, refused }: Option) => ({
  pointsLeft,
  captain,
  refused: refused?.message,
});
