"use client";

import Link from "next/link";
import { useState } from "react";
import {
  draftOf,
  fromRoundRobin,
  NEW_MATCH,
  oddities,
  scheduleBody,
  withAnotherWeek,
  type DraftMatch,
  type DraftWeek,
} from "@/lib/season/schedule-draft";
import type { Week } from "@/lib/season/types";
import { useAct } from "@/lib/season/use-act";
import { saveSchedule, suggestRoundRobin } from "./actions";

const input = "rounded border border-border bg-surface px-2 py-1.5";
const button = `${input} hover:bg-surface-2 disabled:opacity-50`;

export function ScheduleForm({
  seasonId,
  leagueId,
  coaches,
  weeks: saved,
}: {
  seasonId: number;
  leagueId: number;
  /** Coach Slot and name, for everyone in a Pool. */
  coaches: [number, string][];
  weeks: Week[];
}) {
  const [weeks, setWeeks] = useState(() => draftOf(saved));
  const [firstDay, setFirstDay] = useState("");
  const { run, pending, problem } = useAct();
  const notes = oddities(weeks, new Map(coaches));
  const changed = JSON.stringify(weeks) !== JSON.stringify(draftOf(saved));
  const change = (i: number, week: Partial<DraftWeek>) =>
    setWeeks(weeks.map((w, at) => (at === i ? { ...w, ...week } : w)));
  return (
    <div className="space-y-6 text-sm">
      <p className="max-w-2xl text-muted">
        Results come in by themselves when a match is played. To enter a forfeit or correct a
        result, open the match from the{" "}
        <Link href={`/leagues/${leagueId}`} className="text-accent underline">
          league page
        </Link>
        .
      </p>
      {weeks.length === 0 && (
        <div className="space-y-3">
          <label className="flex flex-wrap items-center gap-2">
            First day of week 1
            <input
              type="date"
              value={firstDay}
              onChange={(e) => setFirstDay(e.target.value)}
              className={input}
            />
          </label>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={pending || !firstDay}
              onClick={() =>
                run(async () => {
                  const rounds = await suggestRoundRobin(seasonId);
                  if (typeof rounds === "string") return rounds;
                  setWeeks(fromRoundRobin(rounds, firstDay));
                  return null;
                })
              }
              className={button}
            >
              Start from a round robin
            </button>
            <button
              type="button"
              disabled={pending || !firstDay}
              onClick={() => setWeeks(withAnotherWeek([], firstDay))}
              className={button}
            >
              Start from an empty week
            </button>
          </div>
        </div>
      )}
      <ol className="grid items-start gap-4 lg:grid-cols-2">
        {weeks.map((week, i) => (
          <li
            key={i}
            aria-label={`Week ${i + 1}`}
            className="space-y-3 rounded-lg border border-border bg-surface p-4"
          >
            <WeekFields
              number={i + 1}
              week={week}
              coaches={coaches}
              onChange={(w) => change(i, w)}
              onRemove={() => setWeeks(weeks.filter((_, at) => at !== i))}
              weekCount={weeks.length}
              onMove={(match, to) =>
                setWeeks(
                  weeks.map((w, at) =>
                    at === i
                      ? { ...w, matches: w.matches.filter((m) => m !== match) }
                      : at === to
                        ? { ...w, matches: [...w.matches, match] }
                        : w,
                  ),
                )
              }
            />
            {notes[i]?.map((note) => (
              <p key={note} className="text-muted">
                {note}
              </p>
            ))}
          </li>
        ))}
      </ol>
      {weeks.length > 0 && (
        <button
          type="button"
          onClick={() => setWeeks(withAnotherWeek(weeks, firstDay))}
          className={button}
        >
          Add a week
        </button>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={pending || !changed}
          onClick={() =>
            run(async () => {
              const body = scheduleBody(weeks);
              return typeof body === "string" ? body : saveSchedule(seasonId, body);
            })
          }
          className="rounded bg-accent px-4 py-1.5 font-medium text-background disabled:opacity-50"
        >
          {pending ? "Saving…" : "Save the schedule"}
        </button>
        <span role="status" className="text-muted">
          {changed ? "You have unsaved changes." : saved.length > 0 && "Everything is saved."}
        </span>
      </div>
      {problem}
    </div>
  );
}

function WeekFields({
  number,
  week,
  weekCount,
  coaches,
  onChange,
  onRemove,
  onMove,
}: {
  number: number;
  week: DraftWeek;
  weekCount: number;
  coaches: [number, string][];
  onChange: (week: Partial<DraftWeek>) => void;
  onRemove: () => void;
  onMove: (match: DraftMatch, toWeek: number) => void;
}) {
  const decided = week.matches.some((m) => m.decided);
  const edit = (at: number, match: Partial<DraftMatch>) =>
    onChange({ matches: week.matches.map((m, i) => (i === at ? { ...m, ...match } : m)) });
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="grow text-base font-medium">Week {number}</h2>
        <input
          type="date"
          aria-label={`First day of week ${number}`}
          value={week.startsOn}
          onChange={(e) => onChange({ startsOn: e.target.value })}
          className={input}
        />
        <select
          aria-label={`Kind of week ${number}`}
          value={week.kind}
          onChange={(e) => onChange({ kind: e.target.value as DraftWeek["kind"] })}
          className={input}
        >
          <option value="regular">Regular</option>
          <option value="rivalry">Rivalry (secret until it starts)</option>
          <option value="catch-up">Catch-up</option>
        </select>
      </div>
      <ul className="space-y-2">
        {week.matches.map((match, i) => {
          const label = `week ${number}, match ${i + 1}`;
          return (
            <li key={i} className="flex flex-wrap items-center gap-2">
              <CoachMenu
                label={`First coach in ${label}`}
                coaches={coaches}
                value={match.a}
                not={match.b}
                disabled={match.decided}
                onChange={(a) => edit(i, { a })}
              />
              <span className="text-muted">vs</span>
              <CoachMenu
                label={`Second coach in ${label}`}
                coaches={coaches}
                value={match.b}
                not={match.a}
                disabled={match.decided}
                onChange={(b) => edit(i, { b })}
              />
              <select
                aria-label={`Move ${label}`}
                value=""
                onChange={(e) => onMove(match, Number(e.target.value))}
                className={`${input} w-20`}
              >
                <option value="" disabled>
                  Move
                </option>
                {Array.from({ length: weekCount }, (_, to) => (
                  <option key={to} value={to} disabled={to === number - 1}>
                    To week {to + 1}
                  </option>
                ))}
              </select>
              {match.decided ? (
                <span className="text-muted">Played</span>
              ) : (
                <button
                  type="button"
                  aria-label={`Remove ${label}`}
                  onClick={() => onChange({ matches: week.matches.filter((_, at) => at !== i) })}
                  className="px-2 py-1 text-muted hover:text-foreground"
                >
                  ×
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap gap-4">
        <button
          type="button"
          onClick={() => onChange({ matches: [...week.matches, NEW_MATCH] })}
          className="text-accent underline"
        >
          Add a match to week {number}
        </button>
        {!decided && (
          <button type="button" onClick={onRemove} className="text-muted underline">
            Remove week {number}
          </button>
        )}
      </div>
    </>
  );
}

function CoachMenu({
  label,
  coaches,
  value,
  not,
  disabled,
  onChange,
}: {
  label: string;
  coaches: [number, string][];
  value: number | null;
  /** The other Coach in the Match. */
  not: number | null;
  disabled: boolean;
  onChange: (slot: number) => void;
}) {
  return (
    <select
      aria-label={label}
      value={value ?? ""}
      disabled={disabled}
      onChange={(e) => onChange(Number(e.target.value))}
      className={`${input} w-28 disabled:opacity-60 sm:w-36`}
    >
      <option value="" disabled>
        Coach
      </option>
      {coaches.map(([slot, name]) => (
        <option key={slot} value={slot} disabled={slot === not}>
          {name}
        </option>
      ))}
    </select>
  );
}
