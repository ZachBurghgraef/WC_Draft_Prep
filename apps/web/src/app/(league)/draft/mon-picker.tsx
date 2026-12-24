"use client";

import { useMemo, useState } from "react";
import type { DraftMon } from "@/lib/season/types";
import { MonButton, TILE_GRID } from "./mon-tile";

const SHOWN = 60;

/** Tiles to choose one Pokémon from, with a search. */
export function MonPicker({
  title,
  mons,
  most,
  chosenId,
  onChoose,
}: {
  title: string;
  /** Whoever can still be had, in the order to show them. */
  mons: readonly DraftMon[];
  /** The most points this Coach can pay, or undefined for someone who is only looking. */
  most: number | undefined;
  chosenId: string | null;
  onChoose: (speciesId: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [type, setType] = useState("");
  const [affordable, setAffordable] = useState(false);
  const types = useMemo(() => [...new Set(mons.flatMap((m) => m.types))].sort(), [mons]);
  const tooDear = (m: DraftMon) => (m.points ?? 0) > (most ?? -1);
  const wanted = query.trim().toLowerCase();
  const left = mons.filter(
    (m) =>
      m.name.toLowerCase().includes(wanted) &&
      (!type || m.types.includes(type)) &&
      !(affordable && tooDear(m)),
  );
  return (
    <section aria-label={title} className="space-y-3">
      <h2 className="font-medium">
        {title} ({left.length})
      </h2>
      <div className="flex flex-wrap gap-3 text-sm">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label={`Search ${title.charAt(0).toLowerCase()}${title.slice(1)}`}
          placeholder="Search"
          className="rounded border border-border bg-surface px-3 py-1.5"
        />
        <select
          value={type}
          onChange={(e) => setType(e.target.value)}
          aria-label="Type"
          className="rounded border border-border bg-surface px-3 py-1.5"
        >
          <option value="">Any type</option>
          {types.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        {most !== undefined && (
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={affordable}
              onChange={(e) => setAffordable(e.target.checked)}
            />
            Only what I can afford
          </label>
        )}
      </div>
      <ul className={TILE_GRID}>
        {left.slice(0, SHOWN).map((m) => (
          <li key={m.id}>
            <MonButton
              mon={m}
              disabled={tooDear(m)}
              pressed={m.id === chosenId}
              onClick={() => onChoose(m.id)}
            />
          </li>
        ))}
      </ul>
      {left.length > SHOWN && (
        <p className="text-sm text-muted">
          Showing the first {SHOWN}. Search or pick a type to see others.
        </p>
      )}
    </section>
  );
}
