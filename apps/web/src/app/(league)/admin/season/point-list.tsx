"use client";

import { useState } from "react";
import { ConfirmButton } from "@/components/confirm-button";
import type { DraftMon, Season } from "@/lib/season/types";
import { importTierList, resetTierList, setTierEntry } from "./actions";
import { useAct } from "@/lib/season/use-act";

const SHOWN = 50;
const number =
  "w-16 rounded border border-border bg-surface px-2 py-1 text-right tabular-nums disabled:opacity-50";
const text = (points: number | null) => (points === null ? "" : String(points));
const input = "rounded border border-border bg-surface px-3 py-1.5 disabled:opacity-50";

export function PointList({ season, mons }: { season: Season; mons: DraftMon[] }) {
  const [query, setQuery] = useState("");
  const [show, setShow] = useState<"priced" | "unpriced" | "banned">("priced");
  const fixed = season.rules_fixed;
  const groups = {
    priced: mons.filter((m) => m.points !== null && !m.banned),
    unpriced: mons.filter((m) => m.points === null && !m.banned),
    banned: mons.filter((m) => m.banned),
  };
  const wanted = query.trim().toLowerCase();
  // A search looks everywhere, so an Admin doesn't have to know which group a Pokémon is in.
  const found = wanted
    ? mons.filter((m) => m.name.toLowerCase().includes(wanted))
    : groups[show].toSorted((a, b) => (b.points ?? 0) - (a.points ?? 0));
  return (
    <section className="space-y-4">
      <h2 className="text-lg font-medium">Point list</h2>
      <p className="max-w-2xl text-sm text-muted">
        A Pokémon without a point value can&apos;t be drafted. The second number is what it costs
        instead as a Tera Captain; leave it empty for one that can&apos;t be a captain.{" "}
        {season.tier_list_source && `Values from: ${season.tier_list_source}.`}
        {fixed && " The list is fixed until every pool's draft is finished."}
        {season.drafting_started &&
          !fixed &&
          " Pokémon already drafted keep the points paid for them. Tera Captains cost what this list says now, so changing that changes what their rosters cost."}
      </p>
      <div className="flex flex-wrap gap-3 text-sm">
        <input
          aria-label="Search the point list"
          placeholder="Search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className={input}
        />
        <select
          aria-label="Show"
          value={show}
          disabled={wanted !== ""}
          onChange={(e) => setShow(e.target.value as typeof show)}
          className={input}
        >
          <option value="priced">With points ({groups.priced.length})</option>
          <option value="unpriced">Without points ({groups.unpriced.length})</option>
          <option value="banned">Banned ({groups.banned.length})</option>
        </select>
      </div>
      <ul className="grid gap-x-8 gap-y-1 text-sm lg:grid-cols-2">
        {found.slice(0, SHOWN).map((m) => (
          <Entry
            key={`${m.id} ${m.points} ${m.teraPoints}`}
            seasonId={season.id}
            mon={m}
            fixed={fixed}
          />
        ))}
      </ul>
      {found.length > SHOWN && (
        <p className="text-sm text-muted">
          Showing the first {SHOWN} of {found.length}. Search to find others.
        </p>
      )}
      {!fixed && <Import season={season} />}
    </section>
  );
}

function Entry({ seasonId, mon, fixed }: { seasonId: number; mon: DraftMon; fixed: boolean }) {
  const [points, setPoints] = useState(text(mon.points));
  const [tera, setTera] = useState(text(mon.teraPoints));
  const { run, pending, problem } = useAct();
  const value = points === "" ? null : Number(points);
  const teraValue = value === null || tera === "" ? null : Number(tera);
  return (
    <li>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(() => setTierEntry(seasonId, mon.id, value, teraValue, mon.banned));
        }}
        className="flex items-center gap-3"
      >
        <span className={`grow ${mon.banned ? "text-muted line-through" : ""}`}>{mon.name}</span>
        <input
          type="number"
          min={0}
          max={999}
          aria-label={`Points for ${mon.name}`}
          value={points}
          disabled={fixed}
          onChange={(e) => {
            // One price for both stays one price.
            if (tera === points) setTera(e.target.value);
            setPoints(e.target.value);
          }}
          className={number}
        />
        <input
          type="number"
          min={0}
          max={999}
          aria-label={`Tera Captain points for ${mon.name}`}
          placeholder="–"
          value={tera}
          disabled={fixed || value === null}
          onChange={(e) => setTera(e.target.value)}
          className={number}
        />
        {!fixed && (
          <>
            <button
              disabled={pending || (value === mon.points && teraValue === mon.teraPoints)}
              aria-label={`Save points for ${mon.name}`}
              className="text-accent underline disabled:opacity-30"
            >
              Save
            </button>
            <button
              type="button"
              disabled={pending}
              aria-label={`${mon.banned ? "Unban" : "Ban"} ${mon.name}`}
              onClick={() =>
                run(() => setTierEntry(seasonId, mon.id, mon.points, mon.teraPoints, !mon.banned))
              }
              className="w-12 text-left text-muted underline disabled:opacity-30"
            >
              {mon.banned ? "Unban" : "Ban"}
            </button>
          </>
        )}
      </form>
      {problem}
    </li>
  );
}

function Import({ season }: { season: Season }) {
  const [text, setText] = useState("");
  const [source, setSource] = useState("");
  const [problems, setProblems] = useState<string[]>([]);
  const { run, pending, problem } = useAct();
  return (
    <details className="max-w-2xl space-y-3 text-sm">
      <summary className="cursor-pointer text-accent">Replace the whole list</summary>
      <p className="text-muted">
        Paste one Pokémon per line with its points, straight from a spreadsheet or as
        &quot;Corviknight, 13&quot;. If it costs something else as a Tera Captain, add that after
        it: &quot;Kingambit, 9, 13&quot;, or &quot;Garchomp, 17, -&quot; if it can&apos;t be one.
        Write &quot;ban&quot; instead of points to ban it. Pokémon you leave out can&apos;t be
        drafted.
      </p>
      <textarea
        aria-label="Point list to paste"
        rows={8}
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="w-full rounded border border-border bg-surface px-3 py-2 font-mono text-xs"
      />
      <div className="flex flex-wrap items-start gap-3">
        <input
          aria-label="Where the list is from"
          placeholder="Where it's from"
          value={source}
          maxLength={200}
          onChange={(e) => setSource(e.target.value)}
          className={input}
        />
        <button
          type="button"
          disabled={pending || !text.trim()}
          onClick={() =>
            run(async () => {
              const result = await importTierList(season.id, text, source.trim());
              setProblems(result.problems);
              if (!result.error && result.problems.length === 0) setText("");
              return result.error;
            })
          }
          className="rounded bg-accent px-3 py-1.5 font-medium text-background disabled:opacity-50"
        >
          Replace the list
        </button>
        <ConfirmButton
          label="Go back to the default list"
          warning="This replaces every point value and ban with the ones that ship with the site."
          action={() => resetTierList(season.id)}
        />
      </div>
      {problem}
      {problems.length > 0 && (
        <div role="alert" className="text-red-400">
          <p>Nothing was changed. These lines couldn&apos;t be read:</p>
          <ul className="list-disc pl-5">
            {problems.slice(0, 20).map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
          {problems.length > 20 && <p>and {problems.length - 20} more.</p>}
        </div>
      )}
    </details>
  );
}
