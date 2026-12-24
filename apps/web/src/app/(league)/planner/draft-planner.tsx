"use client";

import { useMemo, useState, useTransition } from "react";
import { ConfirmButton } from "@/components/confirm-button";
import { damageMultiplier, type TypeChart } from "@/lib/coverage";
import { boardMons, pointsLeft, whyNot, type BoardRules } from "@/lib/planner/board";
import type { Board, DraftMon } from "@/lib/season/types";
import { deleteBoard, saveBoard } from "./actions";

type Props = {
  /** null before there's a Season: boards can't be saved. */
  seasonId: number | null;
  mons: DraftMon[];
  boards: Board[];
  rules: BoardRules;
  types: string[];
  chart: TypeChart;
};

const button =
  "rounded border border-border bg-surface px-3 py-1.5 text-sm hover:bg-surface-2 disabled:opacity-50";

export function DraftPlanner({ seasonId, mons, boards, rules, types, chart }: Props) {
  const first = boards[0];
  const [openId, setOpenId] = useState<number | null>(first?.id ?? null);
  const [name, setName] = useState(first?.name ?? "Board 1");
  const [picks, setPicks] = useState<DraftMon[]>(boardMons(first?.species ?? [], mons));
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return mons
      .filter((m) => m.name.toLowerCase().includes(q) && !picks.some((p) => p.id === m.id))
      .slice(0, 8);
  }, [query, mons, picks]);

  const open = (board: Board | null) => {
    setOpenId(board?.id ?? null);
    setName(board?.name ?? `Board ${boards.length + 1}`);
    setPicks(boardMons(board?.species ?? [], mons));
    setError(null);
  };

  const save = (season: number) =>
    start(async () => {
      const saved = await saveBoard(
        season,
        openId,
        name.trim(),
        picks.map((p) => p.id),
      );
      setError(saved.error ?? null);
      if (saved.board) setOpenId(saved.board.id);
    });

  const saved = boards.find((b) => b.id === openId);
  const unsaved =
    saved === undefined
      ? picks.length > 0
      : saved.name !== name.trim() || saved.species.join() !== picks.map((p) => p.id).join();
  const left = pointsLeft(picks, rules);

  return (
    <div className="space-y-4">
      {seasonId !== null && (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <select
            aria-label="Open a board"
            value={openId ?? ""}
            disabled={unsaved || pending}
            title={unsaved ? "Save this board first" : undefined}
            onChange={(e) => open(boards.find((b) => b.id === Number(e.target.value)) ?? null)}
            className="rounded border border-border bg-surface px-3 py-1.5 disabled:opacity-50"
          >
            {boards.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
            <option value="">New board</option>
          </select>
          <input
            aria-label="Board name"
            value={name}
            maxLength={64}
            onChange={(e) => setName(e.target.value)}
            className="rounded border border-border bg-surface px-3 py-1.5"
          />
          <button
            type="button"
            disabled={!unsaved || !name.trim() || pending}
            onClick={() => save(seasonId)}
            className="rounded bg-accent px-3 py-1.5 font-medium text-background disabled:opacity-50"
          >
            {unsaved ? "Save board" : "Saved"}
          </button>
          {unsaved && (
            <button type="button" onClick={() => open(saved ?? null)} className={button}>
              Discard changes
            </button>
          )}
          {saved && !unsaved && (
            <ConfirmButton
              key={saved.id}
              label="Delete board"
              warning={`This deletes "${saved.name}".`}
              action={async () => {
                const refused = await deleteBoard(seasonId, saved.id);
                if (!refused) open(boards.find((b) => b.id !== saved.id) ?? null);
                return refused;
              }}
            />
          )}
          {error && (
            <p role="alert" className="w-full text-red-400">
              {error}
            </p>
          )}
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-[20rem_1fr]">
        <div className="space-y-3">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search Pokémon"
            placeholder={`Search Pokémon (${picks.length}/${rules.rosterSize})`}
            className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-accent"
          />
          {results.length > 0 && (
            <ul className="divide-y divide-border rounded-md border border-border bg-surface text-sm">
              {results.map((m) => {
                const refused = whyNot(picks, m, rules);
                return (
                  <li key={m.id}>
                    <button
                      onClick={() => {
                        setPicks([...picks, m]);
                        setQuery("");
                      }}
                      disabled={refused !== null}
                      className="flex w-full justify-between gap-3 px-3 py-2 text-left hover:bg-surface-2 disabled:opacity-50"
                    >
                      <span>
                        {m.name} <span className="text-muted">{m.types.join(" / ")}</span>
                      </span>
                      <span className="text-muted tabular-nums">{refused ?? m.points}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {left !== null && (
            <p className="text-sm">
              <span className={`font-medium tabular-nums ${left < 0 ? "text-red-400" : ""}`}>
                {left}
              </span>{" "}
              <span className="text-muted">of {rules.pointBudget} points left</span>
            </p>
          )}
          <ul className="space-y-1 text-sm">
            {picks.map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between rounded-md border border-border bg-surface px-3 py-2"
              >
                <span>
                  {p.name} <span className="text-muted">{p.types.join(" / ")}</span>
                </span>
                <span className="flex items-center gap-3">
                  <span className="text-muted tabular-nums">{p.points}</span>
                  <button
                    onClick={() => setPicks(picks.filter((x) => x.id !== p.id))}
                    className="text-muted hover:text-foreground"
                    aria-label={`Remove ${p.name}`}
                  >
                    ×
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <Coverage picks={picks} types={types} chart={chart} />
      </div>
    </div>
  );
}

function Coverage({
  picks,
  types,
  chart,
}: {
  picks: DraftMon[];
  types: string[];
  chart: TypeChart;
}) {
  return (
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
            const m = picks.map((p) => damageMultiplier(chart, atk, p.types));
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
  );
}
