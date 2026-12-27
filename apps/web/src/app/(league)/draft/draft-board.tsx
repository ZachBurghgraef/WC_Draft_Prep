"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { Sprite } from "@/components/sprite";
import { pointColumns } from "@/lib/season/columns";
import {
  ANYTHING,
  asksForMore,
  fits,
  hasTypes,
  NO_SECOND_TYPE,
  typesBeside,
  type SearchFacts,
} from "@/lib/season/mon-search";
import type { DraftMon } from "@/lib/season/types";
import { monLabel } from "./mon-tile";
import { MoreFilters } from "./more-filters";

/** How a Pokémon stands on the board. */
export interface MonState {
  /** Why it can't be chosen. */
  refused?: string;
  /** Someone has it: it stays in its place, crossed out. */
  gone?: boolean;
  chosen?: boolean;
}

/** The Tier List as a draft board: a column for each Point Value with its Pokémon underneath, and
 * next to each what it costs as a Tera Captain. */
export function DraftBoard({
  mons,
  stateOf,
  onPick,
  searchLabel,
  canAfford,
  facts,
}: {
  mons: DraftMon[];
  stateOf: (mon: DraftMon) => MonState;
  onPick: (mon: DraftMon) => void;
  searchLabel: string;
  /** Adds a filter for the ones it accepts. */
  canAfford?: (mon: DraftMon) => boolean;
  /** Adds filters for a second type, kinds of move and base stats. */
  facts?: SearchFacts;
}) {
  const [query, setQuery] = useState("");
  const [type, setType] = useState("");
  const [affordable, setAffordable] = useState(false);
  const [wanted, setWanted] = useState(ANYTHING);
  const types = useMemo(() => [...new Set(mons.flatMap((m) => m.types))].sort(), [mons]);
  // Hues come from the whole list, so filtering never recolors a column.
  const most = useMemo(() => Math.max(1, ...mons.map((m) => m.points ?? 0)), [mons]);

  const typed = query.trim().toLowerCase();
  const matches = mons.flatMap((mon) => {
    const why = fits(facts?.mons[mon.id], wanted);
    return why &&
      mon.name.toLowerCase().includes(typed) &&
      hasTypes(mon.types, type, wanted.second) &&
      (!affordable || !canAfford || canAfford(mon))
      ? [{ mon, why }]
      : [];
  });
  const columns = pointColumns(matches.map(({ mon }) => mon));
  const whyById = new Map(matches.map(({ mon, why }) => [mon.id, why]));
  const filtering = typed !== "" || type !== "" || affordable || asksForMore(wanted);
  const priced = columns.some((c) => c.points !== null);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={(e) => e.target.select()}
          aria-label={searchLabel}
          placeholder={searchLabel}
          className="rounded border border-border bg-surface px-3 py-1.5"
        />
        <select
          value={type}
          onChange={(e) => {
            setType(e.target.value);
            // The second type is chosen from those that go with the first.
            if (wanted.second) setWanted({ ...wanted, second: "" });
          }}
          aria-label="Type"
          className="rounded border border-border bg-surface px-3 py-1.5"
        >
          <option value="">Any type</option>
          {types.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        {facts && type && (
          <select
            value={wanted.second}
            onChange={(e) => setWanted({ ...wanted, second: e.target.value })}
            aria-label="Second type"
            className="rounded border border-border bg-surface px-3 py-1.5"
          >
            <option value="">and any other type</option>
            <option value={NO_SECOND_TYPE}>and no other type</option>
            {typesBeside(mons, type).map((t) => (
              <option key={t} value={t}>
                and {t}
              </option>
            ))}
          </select>
        )}
        {canAfford && (
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={affordable}
              onChange={(e) => setAffordable(e.target.checked)}
            />
            Only what I can afford
          </label>
        )}
        {priced && (
          <p className="text-muted">
            The number beside a name is its cost as a Tera Captain. A dash means it can&apos;t be
            one.
          </p>
        )}
      </div>
      {facts && <MoreFilters groups={facts.groups} wanted={wanted} onChange={setWanted} />}
      {facts && filtering && (
        <p className="flex flex-wrap items-center gap-3 text-sm">
          <span role="status">
            {matches.filter(({ mon }) => !stateOf(mon).gone).length} available with these filters
          </span>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setType("");
              setAffordable(false);
              setWanted(ANYTHING);
            }}
            className="rounded border border-border bg-surface px-3 py-1 hover:bg-surface-2"
          >
            Clear filters
          </button>
        </p>
      )}
      {columns.length === 0 && <p className="text-sm text-muted">No Pokémon match.</p>}
      {/* Wider than the rest of the page, because there can be twenty columns. */}
      <div className="relative left-1/2 flex max-h-[75vh] w-[min(100vw-2rem,110rem)] -translate-x-1/2 gap-1.5 overflow-auto overscroll-x-contain rounded-lg border border-border bg-surface p-1.5 empty:hidden">
        {columns.map(({ points, mons: stack }) => (
          <section
            key={points ?? "none"}
            aria-label={points === null ? "No points" : `${points} points`}
            style={
              { "--tier": points === null ? "var(--muted)" : hue(points / most) } as CSSProperties
            }
            className={`rounded-md bg-[color-mix(in_oklab,var(--tier)_9%,var(--surface))] ${
              priced ? "w-44 shrink-0" : "w-full"
            }`}
          >
            <h3 className="sticky top-0 z-[1] flex items-baseline justify-between rounded-md bg-[color-mix(in_oklab,var(--tier)_32%,var(--surface))] px-2 py-1.5 text-sm font-semibold">
              {heading(points, priced)}
              <span className="text-xs font-normal text-foreground/70 tabular-nums">
                {stack.length}
              </span>
            </h3>
            <ul
              className={
                priced ? "" : "grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-x-1.5"
              }
            >
              {stack.map((m) => (
                <li key={m.id}>
                  <Row mon={m} state={stateOf(m)} why={whyById.get(m.id)} onPick={onPick} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

const heading = (points: number | null, priced: boolean) => {
  if (points !== null) return `${points} ${points === 1 ? "point" : "points"}`;
  return priced ? "Can't be drafted" : "No points yet";
};

/** Red for the dearest column, through yellow, green and blue to violet for the cheapest. */
const hue = (share: number) => `hsl(${Math.round((1 - share) * 285)} 70% 55%)`;

function Row({
  mon,
  state: { refused, gone, chosen },
  why = [],
  onPick,
}: {
  mon: DraftMon;
  state: MonState;
  /** What it has of what the filters ask for. */
  why?: string[];
  onPick: (mon: DraftMon) => void;
}) {
  return (
    <button
      type="button"
      disabled={refused !== undefined}
      aria-pressed={chosen ?? false}
      aria-label={[monLabel(mon, refused), ...why].join(", ")}
      title={refused}
      onClick={() => onPick(mon)}
      className={`flex min-h-9 w-full items-center gap-1.5 rounded px-1 text-left text-xs disabled:cursor-not-allowed ${
        chosen
          ? "bg-accent/20 font-bold ring-2 ring-accent ring-inset"
          : "enabled:hover:bg-foreground/10"
      }`}
    >
      <span className={`shrink-0 ${gone ? "opacity-30 grayscale" : refused ? "opacity-50" : ""}`}>
        <Sprite id={mon.sprite} size={32} />
      </span>
      <span className={`min-w-0 flex-1 leading-tight ${refused ? "text-muted" : ""}`}>
        <span className={gone ? "line-through" : ""}>{mon.name}</span>
        {gone && <span className="block truncate text-[0.65rem]">{refused}</span>}
        {why.length > 0 && (
          <span className="block pb-0.5 text-[0.65rem] text-muted">{why.join(", ")}</span>
        )}
      </span>
      {mon.points !== null && (
        <span
          className={`shrink-0 pr-1 tabular-nums ${
            mon.teraPoints !== null && mon.teraPoints !== mon.points && !refused
              ? "font-semibold text-accent"
              : "text-muted"
          }`}
        >
          {mon.teraPoints ?? "–"}
        </span>
      )}
    </button>
  );
}
