"use client";

import { useMemo, useState } from "react";
import { damageMultiplier, type TypeChart } from "@/lib/coverage";
import type { PlannerSpecies } from "@/lib/dex";

const MAX_PICKS = 12;

type Props = {
  species: PlannerSpecies[];
  types: string[];
  chart: TypeChart;
};

export function DraftPlanner({ species, types, chart }: Props) {
  const [query, setQuery] = useState("");
  const [picks, setPicks] = useState<PlannerSpecies[]>([]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return species
      .filter((s) => s.name.toLowerCase().includes(q) && !picks.some((p) => p.id === s.id))
      .slice(0, 8);
  }, [query, species, picks]);

  const multiplier = (atk: string, defTypes: string[]) => damageMultiplier(chart, atk, defTypes);

  const add = (s: PlannerSpecies) => {
    if (picks.length >= MAX_PICKS) return;
    setPicks([...picks, s]);
    setQuery("");
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[18rem_1fr]">
      <div className="space-y-3">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Search Pokémon (${picks.length}/${MAX_PICKS})`}
          className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-accent"
        />
        {results.length > 0 && (
          <ul className="divide-y divide-border rounded-md border border-border bg-surface text-sm">
            {results.map((s) => (
              <li key={s.id}>
                <button
                  onClick={() => add(s)}
                  className="flex w-full justify-between px-3 py-2 text-left hover:bg-surface-2"
                >
                  <span>{s.name}</span>
                  <span className="text-muted">{s.types.join(" / ")}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <ul className="space-y-1 text-sm">
          {picks.map((p) => (
            <li
              key={p.id}
              className="flex items-center justify-between rounded-md border border-border bg-surface px-3 py-2"
            >
              <span>
                {p.name} <span className="text-muted">· {p.tier}</span>
              </span>
              <button
                onClick={() => setPicks(picks.filter((x) => x.id !== p.id))}
                className="text-muted hover:text-foreground"
                aria-label={`Remove ${p.name}`}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="overflow-x-auto rounded-lg border border-border bg-surface">
        <table className="w-full text-sm">
          <thead className="text-muted">
            <tr className="border-b border-border">
              <th className="px-3 py-2 text-left font-medium">Attacking type</th>
              <th className="px-3 py-2 text-right font-medium">Weak</th>
              <th className="px-3 py-2 text-right font-medium">Resist</th>
              <th className="px-3 py-2 text-right font-medium">Immune</th>
            </tr>
          </thead>
          <tbody>
            {types.map((atk) => {
              const m = picks.map((p) => multiplier(atk, p.types));
              const weak = m.filter((x) => x > 1).length;
              const resist = m.filter((x) => x > 0 && x < 1).length;
              const immune = m.filter((x) => x === 0).length;
              const danger = weak > 0 && weak > resist + immune;
              return (
                <tr key={atk} className="border-b border-border last:border-0">
                  <td className={`px-3 py-1.5 ${danger ? "text-red-400" : ""}`}>{atk}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{weak || "–"}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{resist || "–"}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{immune || "–"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
