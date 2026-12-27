import { useState, type ReactNode } from "react";
import { TypeBadge } from "@/components/type-badge";
import type { StatId } from "@/lib/format";
import {
  COMPARISONS,
  filterKey,
  NEW_RULE,
  newFilter,
  ONE_TYPE,
  STATS,
  type Filter,
  type SearchFacts,
  type StatRule,
} from "@/lib/season/mon-search";

/** The search as blocks: a Coach chooses a kind of filter to add, then what it should ask for. */
export function FilterBlocks({
  filters,
  onChange,
  types,
  groups,
  abilities,
  available,
}: {
  filters: Filter[];
  onChange: (filters: Filter[]) => void;
  types: string[];
  groups: SearchFacts["groups"];
  /** Every ability somebody could have, by name. */
  abilities: string[];
  /** How many Pokémon are left to take. */
  available: number;
}) {
  const plain = (["types", "abilities", "stats", "affordable"] as const).map((kind) =>
    newFilter(kind),
  );
  const moves = groups.map(({ title }) => newFilter("moves", title));
  const all = [...plain, ...moves];
  const added = new Set(filters.map(filterKey));
  const option = (filter: Filter) => (
    <option
      key={filterKey(filter)}
      value={filterKey(filter)}
      disabled={added.has(filterKey(filter))}
    >
      {titleOf(filter)}
    </option>
  );
  const change = (changed: Filter) =>
    onChange(filters.map((f) => (filterKey(f) === filterKey(changed) ? changed : f)));

  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap items-start gap-3">
        {filters.map((filter) => (
          <Block
            key={filterKey(filter)}
            title={titleOf(filter)}
            onRemove={() => onChange(filters.filter((f) => f !== filter))}
          >
            {filter.kind === "types" && (
              <Choices
                filter={filter}
                options={[...types, ONE_TYPE].map((id) => ({ id, label: id }))}
                onChange={change}
              />
            )}
            {filter.kind === "moves" && (
              <Choices
                filter={filter}
                options={groups.find((g) => g.title === filter.group)?.kinds ?? []}
                onChange={change}
              />
            )}
            {filter.kind === "abilities" && (
              <Abilities filter={filter} abilities={abilities} onChange={change} />
            )}
            {filter.kind === "stats" && <Stats filter={filter} onChange={change} />}
          </Block>
        ))}
        <select
          value=""
          onChange={(e) => {
            const chosen = all.find((filter) => filterKey(filter) === e.target.value);
            if (chosen) onChange([...filters, chosen]);
          }}
          aria-label="Add a filter"
          className="rounded-lg border border-dashed border-accent bg-surface px-3 py-2 font-medium"
        >
          <option value="">+ Add a filter</option>
          {plain.map(option)}
          <optgroup label="Moves">{moves.map(option)}</optgroup>
        </select>
      </div>
      {filters.length > 0 && (
        <p className="flex flex-wrap items-center gap-3">
          <span role="status">
            {available} available with {filters.length === 1 ? "this filter" : "these filters"}
          </span>
          <button
            type="button"
            onClick={() => onChange([])}
            className="rounded border border-border bg-surface px-3 py-1 hover:bg-surface-2"
          >
            Clear filters
          </button>
        </p>
      )}
    </div>
  );
}

const TITLES = {
  types: "Type",
  abilities: "Ability",
  stats: "Base stats",
  affordable: "Only what I can afford",
};

/** Most abilities to offer at once. */
const SHOWN = 8;

const CHIP = "flex min-h-8 items-center rounded-md border px-2 py-1 text-xs";
const CHIP_ON = "border-accent bg-accent/20 font-bold ring-1 ring-accent";
const CHIP_OFF = "border-border bg-surface-2 hover:border-foreground/40";

const titleOf = (filter: Filter) => (filter.kind === "moves" ? filter.group : TITLES[filter.kind]);

function Block({
  title,
  onRemove,
  children,
}: {
  title: string;
  onRemove: () => void;
  children: ReactNode;
}) {
  return (
    <div
      role="group"
      aria-label={title}
      className="max-w-md space-y-2 rounded-lg border border-border bg-surface p-3"
    >
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-medium">{title}</h3>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove the ${title} filter`}
          className="-my-1.5 -mr-1.5 h-8 w-8 rounded text-base text-muted hover:text-foreground"
        >
          ×
        </button>
      </div>
      {children}
    </div>
  );
}

type ChoiceFilter = Extract<Filter, { chosen: string[] }>;

/** Buttons to switch on and off, and once two are on, whether a Pokémon needs both. */
function Choices({
  filter,
  options,
  onChange,
}: {
  filter: ChoiceFilter;
  options: { id: string; label: string; tag?: string }[];
  onChange: (filter: Filter) => void;
}) {
  const { chosen, every } = filter;
  const byType = filter.kind === "types" || options.some(({ id, label }) => id !== label);
  return (
    <>
      <div className="flex flex-wrap gap-1.5">
        {options.map(({ id, label, tag }) => {
          const on = chosen.includes(id);
          return (
            <button
              key={id}
              type="button"
              aria-pressed={on}
              aria-label={label}
              title={tag}
              onClick={() =>
                onChange({
                  ...filter,
                  chosen: on ? chosen.filter((c) => c !== id) : [...chosen, id],
                })
              }
              className={`${CHIP} ${on ? CHIP_ON : CHIP_OFF}`}
            >
              {byType && id !== ONE_TYPE ? <TypeBadge type={label} className="w-10" /> : label}
            </button>
          );
        })}
      </div>
      {chosen.length > 1 && (
        <div role="group" aria-label="How many it needs" className="flex gap-3 text-xs">
          {[false, true].map((needsAll) => (
            <label key={String(needsAll)} className="flex min-h-6 items-center gap-1.5">
              <input
                type="radio"
                checked={every === needsAll}
                onChange={() => onChange({ ...filter, every: needsAll })}
              />
              {needsAll ? "Has all of these" : "Has any of these"}
            </label>
          ))}
        </div>
      )}
    </>
  );
}

/** Abilities are too many for buttons, so a Coach types a name and picks from the matches. */
function Abilities({
  filter,
  abilities,
  onChange,
}: {
  filter: ChoiceFilter;
  abilities: string[];
  onChange: (filter: Filter) => void;
}) {
  const [typed, setTyped] = useState("");
  const { chosen } = filter;
  const add = (ability: string) => {
    onChange({ ...filter, chosen: [...chosen, ability] });
    setTyped("");
  };
  const wanted = typed.trim().toLowerCase();
  const matches =
    wanted === ""
      ? []
      : abilities
          .filter((a) => !chosen.includes(a) && a.toLowerCase().includes(wanted))
          // Names that start with it come first.
          .sort((a, b) => a.toLowerCase().indexOf(wanted) - b.toLowerCase().indexOf(wanted))
          .slice(0, SHOWN);
  return (
    <>
      {chosen.length > 0 && (
        <ul className="flex flex-wrap items-center gap-1.5 text-xs">
          {chosen.map((ability, i) => (
            <li key={ability} className="flex items-center gap-1.5">
              {i > 0 && <span className="text-muted">or</span>}
              <button
                type="button"
                aria-label={`Remove ${ability}`}
                onClick={() => onChange({ ...filter, chosen: chosen.filter((a) => a !== ability) })}
                className={`${CHIP} ${CHIP_ON}`}
              >
                {ability}&nbsp;<span aria-hidden>×</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && matches[0]) add(matches[0]);
        }}
        aria-label="Ability name"
        placeholder="Such as Levitate"
        className="w-full rounded border border-border bg-surface-2 px-2 py-1"
      />
      {matches.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {matches.map((ability) => (
            <button
              key={ability}
              type="button"
              onClick={() => add(ability)}
              className={`${CHIP} ${CHIP_OFF}`}
            >
              {ability}
            </button>
          ))}
        </div>
      )}
      {wanted !== "" && matches.length === 0 && <p className="text-xs text-muted">No match.</p>}
    </>
  );
}

const field = "rounded border border-border bg-surface-2 px-2 py-1";

/** Lines that each read as a sentence: HP, greater than, 80. */
function Stats({
  filter,
  onChange,
}: {
  filter: Extract<Filter, { kind: "stats" }>;
  onChange: (filter: Filter) => void;
}) {
  const { rules } = filter;
  const setRule = (i: number, change: Partial<StatRule>) =>
    onChange({ ...filter, rules: rules.map((r, at) => (at === i ? { ...r, ...change } : r)) });
  return (
    <>
      <ul className="space-y-2">
        {rules.map(({ stat, comparison, value }, i) => (
          <li key={i} className="flex flex-wrap items-center gap-1.5">
            <select
              value={stat}
              onChange={(e) => setRule(i, { stat: e.target.value as StatId })}
              aria-label="Stat"
              className={field}
            >
              {STATS.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
            <select
              value={comparison}
              onChange={(e) => setRule(i, { comparison: e.target.value as StatRule["comparison"] })}
              aria-label="Comparison"
              className={field}
            >
              {COMPARISONS.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={255}
              value={value ?? ""}
              onChange={(e) =>
                setRule(i, { value: e.target.value === "" ? null : Number(e.target.value) })
              }
              aria-label="Number"
              placeholder="80"
              className={`${field} w-16 tabular-nums`}
            />
            {rules.length > 1 && (
              <button
                type="button"
                onClick={() => onChange({ ...filter, rules: rules.filter((_, at) => at !== i) })}
                aria-label={`Remove stat ${i + 1}`}
                className="h-8 w-8 rounded text-muted hover:text-foreground"
              >
                ×
              </button>
            )}
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => onChange({ ...filter, rules: [...rules, NEW_RULE] })}
        className="text-xs text-accent hover:underline"
      >
        + Add another stat
      </button>
    </>
  );
}
