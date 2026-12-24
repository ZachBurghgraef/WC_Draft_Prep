"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { BOTH_SIDES, SideLabel, type Side } from "@/components/team-label";
import { teraParam, type Tera } from "@/lib/prep/tera";

type Choice = { name: string; types: readonly string[] };
type Teras = Partial<Record<Side, Tera>>;

const SELECT =
  "h-8 min-w-0 rounded-md border border-border bg-surface-2 px-2 text-sm text-foreground disabled:opacity-50";

/**
 * A menu for each team, to Terastallize one of its Pokémon. The choice goes in the page's address,
 * and what is inside the menus follows it.
 */
export function TeraMenus({
  choices,
  teras,
  children,
}: {
  choices: Record<Side, readonly Choice[]>;
  teras: Teras;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [chosen, setChosen] = useState<Teras>(teras);
  const choose = (side: Side, tera: Tera | undefined) => {
    const next = { ...chosen, [side]: tera };
    setChosen(next);
    const params = new URLSearchParams();
    for (const team of BOTH_SIDES) {
      if (next[team]?.type) params.set(team, teraParam(next[team]));
    }
    startTransition(() => {
      router.replace(`/prep/facts?${params}`, { scroll: false });
    });
  };
  return (
    <div className="space-y-10">
      <div className="sticky top-14 z-10 flex flex-wrap items-center gap-x-8 gap-y-2 rounded-xl border border-border bg-surface/95 px-4 py-2.5 text-sm shadow-lg backdrop-blur">
        <h2 className="font-bold">Terastallize</h2>
        {BOTH_SIDES.map((side) => (
          <TeraMenu
            key={side}
            side={side}
            choices={choices[side]}
            tera={chosen[side]}
            onChoose={(tera) => {
              choose(side, tera);
            }}
          />
        ))}
        <span role="status" className="text-xs text-muted">
          {pending && "Working it out…"}
        </span>
      </div>
      <div className={`space-y-10 transition-opacity ${pending ? "opacity-60" : ""}`}>
        {children}
      </div>
    </div>
  );
}

function TeraMenu({
  side,
  choices,
  tera,
  onChoose,
}: {
  side: Side;
  choices: readonly Choice[];
  /** Its type is empty until one is picked. */
  tera?: Tera;
  onChoose: (tera: Tera | undefined) => void;
}) {
  const types = choices.find(({ name }) => name === tera?.pokemon)?.types ?? [];
  const team = side === "you" ? "your team" : "the opponent";
  return (
    <div className="flex items-center gap-2">
      <SideLabel side={side} />
      <select
        aria-label={`Pokémon to Terastallize for ${team}`}
        className={SELECT}
        value={tera?.pokemon ?? ""}
        onChange={(event) => {
          const next = choices.find(({ name }) => name === event.target.value);
          // Keep the type when switching Pokémon, unless the new one can't have it. Ogerpon and
          // Terapagos only have one to pick.
          const kept = next?.types.find((type) => type === tera?.type);
          const type = kept ?? (next?.types.length === 1 ? next.types[0] : undefined);
          onChoose(next && { pokemon: next.name, type: type ?? "" });
        }}
      >
        <option value="">Nobody</option>
        {choices.map(({ name }) => (
          <option key={name}>{name}</option>
        ))}
      </select>
      <select
        aria-label={`Tera type for ${team}`}
        className={SELECT}
        disabled={!tera}
        value={tera?.type ?? ""}
        onChange={(event) => {
          if (tera) onChoose({ ...tera, type: event.target.value });
        }}
      >
        <option value="" disabled>
          Tera type
        </option>
        {types.map((type) => (
          <option key={type}>{type}</option>
        ))}
      </select>
    </div>
  );
}
