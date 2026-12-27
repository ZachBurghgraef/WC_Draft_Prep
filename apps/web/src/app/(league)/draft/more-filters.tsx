import { STATS, type SearchFacts, type Wanted } from "@/lib/season/mon-search";

/** Filters for kinds of move and base stats. */
export function MoreFilters({
  groups,
  wanted,
  onChange,
}: {
  groups: SearchFacts["groups"];
  wanted: Wanted;
  onChange: (wanted: Wanted) => void;
}) {
  const { atLeast, kinds } = wanted;
  const labels = new Map(groups.flatMap((g) => g.kinds.map((kind) => [kind.id, kind.label])));
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <select
          value=""
          onChange={(e) => onChange({ ...wanted, kinds: [...kinds, e.target.value] })}
          aria-label="Add a kind of move"
          className="max-w-full rounded border border-border bg-surface px-3 py-1.5"
        >
          <option value="">Has a kind of move…</option>
          {groups.map((group) => (
            <optgroup key={group.title} label={group.title}>
              {group.kinds.map(({ id, label, tag }) => (
                <option key={id} value={id} disabled={kinds.includes(id)}>
                  {tag ? `${label} (${tag})` : label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        {kinds.map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => onChange({ ...wanted, kinds: kinds.filter((k) => k !== id) })}
            aria-label={`Remove ${labels.get(id)}`}
            className="rounded-full border border-accent bg-accent/10 px-3 py-1 hover:bg-accent/20"
          >
            {labels.get(id)} <span aria-hidden>×</span>
          </button>
        ))}
      </div>
      <fieldset className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
        <legend className="float-left mr-3 text-muted">Base stats of at least</legend>
        {STATS.map(({ id, label, name }) => (
          <label key={id} className="flex items-center gap-1.5">
            {label}
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={255}
              value={atLeast[id] ?? ""}
              onChange={(e) =>
                onChange({
                  ...wanted,
                  atLeast: {
                    ...atLeast,
                    [id]: e.target.value === "" ? undefined : Number(e.target.value),
                  },
                })
              }
              aria-label={`Lowest base ${name}`}
              className="w-16 rounded border border-border bg-surface px-2 py-1 tabular-nums"
            />
          </label>
        ))}
      </fieldset>
    </>
  );
}
