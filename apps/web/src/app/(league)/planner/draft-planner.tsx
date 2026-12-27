"use client";

import { useMemo, useState, useTransition } from "react";
import { DraftBoard, type MonState } from "@/app/(league)/draft/draft-board";
import { MonOnBoard, TILE_GRID } from "@/app/(league)/draft/mon-tile";
import { ConfirmButton } from "@/components/confirm-button";
import { teamCoverage, type TypeChart } from "@/lib/coverage";
import type { BaseStats } from "@/lib/dex";
import { boardRoster } from "@/lib/planner/board";
import { draftRules, type Limits, type Roster } from "@/lib/season/draft-rules";
import type { Board, DraftMon } from "@/lib/season/types";
import { deleteBoard, saveBoard } from "./actions";
import { PickComparison } from "./pick-comparison";

type Props = {
  /** null before there's a Season: boards can't be saved. */
  seasonId: number | null;
  mons: DraftMon[];
  boards: Board[];
  limits: Limits;
  types: string[];
  chart: TypeChart;
  /** By Pokémon id. */
  stats: Record<string, BaseStats>;
  formatId: string;
};

const button =
  "rounded border border-border bg-surface px-3 py-1.5 text-sm hover:bg-surface-2 disabled:opacity-50";

export function DraftPlanner({
  seasonId,
  mons,
  boards,
  limits,
  types,
  chart,
  stats,
  formatId,
}: Props) {
  const first = boards[0];
  const [openId, setOpenId] = useState<number | null>(first?.id ?? null);
  const [name, setName] = useState(first?.name ?? "Board 1");
  const [roster, setRoster] = useState<Roster>(boardRoster(first, mons));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const { mons: picks, captains } = roster;
  const rules = useMemo(() => draftRules(limits, mons), [limits, mons]);
  const stateOf = (m: DraftMon): MonState => {
    if (picks.some((p) => p.id === m.id)) return { chosen: true };
    const { refused } = rules.waysToPick(roster, m);
    return { refused: refused?.message, explain: refused?.code === "same-species" };
  };
  const toggle = (m: DraftMon) => {
    if (picks.some((p) => p.id === m.id)) return setRoster(rules.dropping(roster, m.id));
    const { captainOnly } = rules.waysToPick(roster, m);
    setRoster({ mons: [...picks, m], captains: captainOnly ? [...captains, m.id] : captains });
  };
  const setCaptain = (m: DraftMon, captain: boolean) =>
    setRoster({
      mons: picks,
      captains: captain ? [...captains, m.id] : captains.filter((id) => id !== m.id),
    });

  const open = (board: Board | null) => {
    setOpenId(board?.id ?? null);
    setName(board?.name ?? `Board ${boards.length + 1}`);
    setRoster(boardRoster(board ?? undefined, mons));
    setError(null);
  };

  const save = (season: number) =>
    start(async () => {
      const saved = await saveBoard(
        season,
        openId,
        name.trim(),
        picks.map((p) => p.id),
        [...captains],
      );
      setError(saved.error ?? null);
      if (saved.board) setOpenId(saved.board.id);
    });

  const saved = boards.find((b) => b.id === openId);
  const unsaved =
    saved === undefined
      ? picks.length > 0
      : saved.name !== name.trim() ||
        saved.species.join() !== picks.map((p) => p.id).join() ||
        saved.tera_captains.toSorted().join() !== captains.toSorted().join();
  const { pointsLeft: left, mostForNext, captainPoints } = rules.tally(roster);
  const problems = rules.problems(roster);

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
      <section aria-label="On this board" className="space-y-3">
        <p className="text-sm">
          <span className="text-muted">
            {picks.length} of {limits.rosterSize} Pokémon
          </span>
          {left !== null && (
            <>
              <span className="text-muted">, </span>
              <span className={`font-medium tabular-nums ${left < 0 ? "text-red-400" : ""}`}>
                {left}
              </span>{" "}
              <span className="text-muted">of {limits.pointBudget} points left</span>
            </>
          )}
        </p>
        {mostForNext !== null && (
          <p className="text-sm text-muted">
            {picks.length < limits.rosterSize &&
              `You can spend up to ${Math.max(0, mostForNext)} on your next Pokémon and still fill your roster. `}
            {limits.teraCaptains > 0 &&
              `${captains.length} of ${limits.teraCaptains} Tera Captains, using ${captainPoints} of ${limits.teraBudget} captain points.`}
          </p>
        )}
        {problems.length > 0 && (
          <div role="status" aria-label="What the draft wouldn't allow" className="text-sm">
            <p className="font-medium text-red-400">The draft wouldn&apos;t allow this board.</p>
            <ul className="list-disc pl-5">
              {problems.map(({ ids, message }) => (
                <li key={`${ids.join()} ${message}`}>
                  {ids.map((id) => `${picks.find((p) => p.id === id)?.name}: `)}
                  {message}
                </li>
              ))}
            </ul>
          </div>
        )}
        {picks.length === 0 ? (
          <p className="text-sm text-muted">Pick Pokémon from the board below to add them.</p>
        ) : (
          <ul className={TILE_GRID}>
            {picks.map((p) => (
              <li key={p.id}>
                <MonOnBoard
                  mon={p}
                  captain={captains.includes(p.id)}
                  problem={problems.find(({ ids }) => ids.includes(p.id))?.message}
                  noCaptain={
                    captains.includes(p.id) ? undefined : rules.whyNotCaptain(roster, p)?.message
                  }
                  onCaptain={
                    limits.teraCaptains > 0 ? (captain) => setCaptain(p, captain) : undefined
                  }
                  onRemove={() => toggle(p)}
                />
              </li>
            ))}
          </ul>
        )}
      </section>
      <PickComparison
        mons={mons}
        board={roster}
        rules={rules}
        types={types}
        chart={chart}
        stats={stats}
        formatId={formatId}
      />
      <DraftBoard mons={mons} stateOf={stateOf} onPick={toggle} searchLabel="Search Pokémon" />
      <Coverage picks={picks} types={types} chart={chart} />
    </div>
  );
}

function Coverage({
  picks,
  types,
  chart,
}: {
  picks: readonly DraftMon[];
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
          {teamCoverage(chart, types, picks).map(({ type, weak, resist, immune }) => {
            const danger = weak > 0 && weak > resist + immune;
            return (
              <tr key={type} className="border-b border-border last:border-0">
                <td className={`px-3 py-1.5 ${danger ? "text-red-400" : ""}`}>{type}</td>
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
