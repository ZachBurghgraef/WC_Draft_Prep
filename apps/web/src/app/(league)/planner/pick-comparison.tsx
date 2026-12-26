"use client";

import { useState, useTransition, type ReactNode } from "react";
import { STATS } from "@/app/(league)/prep/facts/base-stats";
import { Sprite } from "@/components/sprite";
import { TypeBadge } from "@/components/type-badge";
import type { TypeChart, TypeCounts } from "@/lib/coverage";
import { boardWith, coverageChanges, type Option } from "@/lib/planner/compare";
import type { DraftRules, Roster } from "@/lib/season/draft-rules";
import type { DraftMon } from "@/lib/season/types";
import { compareFacts, type Facts } from "./actions";

type Props = {
  mons: DraftMon[];
  board: Roster;
  rules: DraftRules;
  types: string[];
  chart: TypeChart;
};

/** Two Pokémon side by side, and what the open board would be with each, without adding either. */
export function PickComparison({ mons, board, rules, types, chart }: Props) {
  const [names, setNames] = useState<[string, string]>(["", ""]);
  const [loaded, setLoaded] = useState<{ key: string; facts: Facts | null } | null>(null);
  const [pending, start] = useTransition();
  const find = (name: string) =>
    mons.find((m) => m.name.toLowerCase() === name.trim().toLowerCase());
  const [first, second] = [find(names[0]), find(names[1])];
  const same = first !== undefined && first === second;
  const formes = first ? mons.filter((m) => m.species === first.species && m !== first) : [];

  const change = (next: [string, string]) => {
    setNames(next);
    const [a, b] = [find(next[0]), find(next[1])];
    if (!a || !b || a === b) return;
    const key = `${a.id} ${b.id}`;
    if (loaded?.key === key && loaded.facts) return;
    start(async () => {
      const facts = await compareFacts(a.id, b.id).catch(() => null);
      start(() => setLoaded({ key, facts }));
    });
  };
  const answer = first && second && loaded?.key === `${first.id} ${second.id}` ? loaded : null;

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
              change(i === 0 ? [e.target.value, names[1]] : [names[0], e.target.value])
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
                onClick={() => change([first.name, m.name])}
                className="rounded border border-border bg-surface px-2 py-1 text-foreground hover:bg-surface-2 aria-pressed:border-accent"
              >
                {m.name}
              </button>
            ))}
          </span>
        )}
      </div>
      {same && <p className="text-sm text-muted">Choose two different Pokémon.</p>}
      {first && second && !same && (
        <Comparison
          pair={[first, second]}
          options={[boardWith(rules, board, first, second), boardWith(rules, board, second, first)]}
          facts={answer?.facts ?? null}
          failed={answer !== null && answer.facts === null && !pending}
          types={types}
          chart={chart}
        />
      )}
    </section>
  );
}

function Comparison({
  pair: [first, second],
  options: [one, two],
  facts,
  failed,
  types,
  chart,
}: {
  pair: [DraftMon, DraftMon];
  options: [Option, Option];
  facts: Facts | null;
  failed: boolean;
  types: string[];
  chart: TypeChart;
}) {
  const changes = coverageChanges(chart, types, [one.roster, two.roster]);
  const total = (stats: Facts["first"]) => STATS.reduce((sum, { id }) => sum + stats[id], 0);
  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-surface">
      <table className="w-full table-fixed text-sm">
        <thead>
          <tr className="border-b border-border">
            <td className="w-24 sm:w-40" />
            {[first, second].map((m) => (
              <th key={m.id} scope="col" className="px-3 py-2 text-left font-medium">
                <Sprite id={m.sprite} size={48} />
                {m.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(first.points ?? second.points) !== null && (
            <Row label="Cost" cells={[cost(first), cost(second)]} />
          )}
          <Row
            label="Typing"
            cells={[<Types key="1" mon={first} />, <Types key="2" mon={second} />]}
          />
          {facts && (
            <>
              {STATS.map(({ id, name }) => (
                <Numbers key={id} label={name} values={[facts.first[id], facts.second[id]]} />
              ))}
              <Numbers label="Total" values={[total(facts.first), total(facts.second)]} />
            </>
          )}
          <Heading>Your board with each</Heading>
          {one.pointsLeft !== null && <Row label="Points left" cells={[left(one), left(two)]} />}
          {(one.refused ?? two.refused) && (
            <Row
              label="Allowed?"
              cells={[one, two].map((o) => (o.refused ? `No: ${o.refused.message}` : "Yes"))}
            />
          )}
          {changes.map(({ type, first: a, second: b }) => (
            <Row key={type} label={`Against ${type}`} cells={[counts(a), counts(b)]} />
          ))}
          {changes.length === 0 && (
            <Wide>Your team takes every attacking type the same way with either one.</Wide>
          )}
          {facts?.moves.map(({ title, first: a, second: b, both }) => (
            <MoveRows key={title} title={title} cells={[a, b]} both={both} />
          ))}
          {!facts && (
            <Wide>
              {failed
                ? "Couldn't load stats and moves. Choose a Pokémon again to retry."
                : "Loading stats and moves…"}
            </Wide>
          )}
        </tbody>
      </table>
    </div>
  );
}

const cost = ({ points, teraPoints, banned }: DraftMon) => {
  if (banned) return "Banned this season";
  if (points === null) return "No point value";
  const captain =
    teraPoints === null ? "can't be a Tera Captain" : `${teraPoints} as a Tera Captain`;
  return `${points}, ${captain}`;
};
const left = ({ pointsLeft, captain }: Option) =>
  `${pointsLeft}${captain ? ", as a Tera Captain" : ""}`;
const counts = ({ weak, resist, immune }: TypeCounts) =>
  [weak && `${weak} weak`, resist && `${resist} resist`, immune && `${immune} immune`]
    .filter(Boolean)
    .join(", ") || "All neutral";

const Types = ({ mon }: { mon: DraftMon }) => (
  <span className="flex gap-1">
    {mon.types.map((t) => (
      <TypeBadge key={t} type={t} className="w-10 text-xs" />
    ))}
  </span>
);

const Heading = ({ children }: { children: ReactNode }) => (
  <tr className="border-t border-border bg-surface-2">
    <th scope="colgroup" colSpan={3} className="px-3 py-1.5 text-left font-medium">
      {children}
    </th>
  </tr>
);

const Wide = ({ children }: { children: ReactNode }) => (
  <tr>
    <td colSpan={3} className="px-3 py-1.5 text-muted">
      {children}
    </td>
  </tr>
);

function Row({ label, cells }: { label: string; cells: ReactNode[] }) {
  return (
    <tr>
      <th scope="row" className="px-3 py-1 text-left align-top font-normal text-muted">
        {label}
      </th>
      {cells.map((cell, i) => (
        <td key={i} className="px-3 py-1 align-top">
          {cell}
        </td>
      ))}
    </tr>
  );
}

/** The higher number stands out. */
function Numbers({ label, values }: { label: string; values: [number, number] }) {
  const best = Math.max(...values);
  const tied = values[0] === values[1];
  return (
    <Row
      label={label}
      cells={values.map((v, i) => (
        <span
          key={i}
          className={`tabular-nums ${!tied && v === best ? "font-semibold text-accent" : ""}`}
        >
          {v}
        </span>
      ))}
    />
  );
}

function MoveRows({ title, cells, both }: { title: string; cells: string[][]; both: string[] }) {
  return (
    <>
      <Heading>{title}</Heading>
      {cells.some((names) => names.length > 0) && (
        <Row label="Only it gets" cells={cells.map((names) => names.join(", ") || "–")} />
      )}
      {both.length > 0 && (
        <tr>
          <th scope="row" className="px-3 py-1 text-left align-top font-normal text-muted">
            Both get
          </th>
          <td colSpan={2} className="px-3 py-1">
            {both.join(", ")}
          </td>
        </tr>
      )}
    </>
  );
}
