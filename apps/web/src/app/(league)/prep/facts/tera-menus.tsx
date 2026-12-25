"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { BOTH_SIDES, SideLabel, SIDES, type Side } from "@/components/team-label";
import { teraParam, type Tera } from "@/lib/prep/tera";

type Choice = { name: string; types: readonly string[] };

/** One for each row of a team's column. A Tera's type is empty until one is picked. */
type Slots = readonly (Tera | undefined)[];

type Menu = {
  choices: readonly Choice[];
  /** Whether the choices are the team's Tera Captains. Then each has its own row from the start. */
  captains: boolean;
  rows: number;
};

function slotsOf({ choices, captains, rows }: Menu, teras: readonly Tera[]): Slots {
  if (!captains) return Array.from({ length: rows }, (_, i) => teras[i]);
  return choices.map(
    ({ name }) => teras.find((tera) => tera.pokemon === name) ?? { pokemon: name, type: "" },
  );
}

const SELECT =
  "h-8 min-w-0 rounded-md border border-border bg-surface-2 px-2 text-sm text-foreground disabled:opacity-50";

/**
 * A column of menus for each team, to Terastallize its Pokémon. The choice goes in the page's address,
 * and what is inside the menus follows it.
 */
export function TeraMenus({
  menus,
  teras,
  vs,
  children,
}: {
  menus: Record<Side, Menu>;
  teras: Record<Side, readonly Tera[]>;
  /** The opponent's Coach Slot, unless the teams are samples. */
  vs?: number;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const boost = useSearchParams().get("boost");
  const [pending, startTransition] = useTransition();
  const [chosen, setChosen] = useState<Record<Side, Slots>>({
    you: slotsOf(menus.you, teras.you),
    opponent: slotsOf(menus.opponent, teras.opponent),
  });
  const choose = (side: Side, slot: number, tera: Tera | undefined) => {
    const next = { ...chosen, [side]: chosen[side].map((old, i) => (i === slot ? tera : old)) };
    setChosen(next);
    const params = new URLSearchParams(vs === undefined ? {} : { vs: String(vs) });
    for (const team of BOTH_SIDES) {
      for (const picked of next[team]) {
        if (picked?.type) params.append(team, teraParam(picked));
      }
    }
    if (boost) params.set("boost", boost);
    startTransition(() => {
      router.replace(`/prep/facts?${params}`, { scroll: false });
    });
  };
  return (
    <div className="space-y-10">
      <div className="sticky top-14 z-10 flex flex-wrap items-start gap-x-8 gap-y-2 rounded-xl border border-border bg-surface/95 px-4 py-2.5 text-sm shadow-lg backdrop-blur">
        <h2 className="flex h-8 items-center font-bold">Terastallize</h2>
        {BOTH_SIDES.filter((side) => menus[side].rows > 0).map((side) => (
          <div
            key={side}
            role="group"
            aria-label={`${SIDES[side].label} Tera`}
            className="flex gap-3"
          >
            <span className="flex h-8 items-center">
              <SideLabel side={side} />
            </span>
            <div className="space-y-1.5">
              {chosen[side].map((tera, slot) => (
                <TeraMenu
                  key={slot}
                  number={slot + 1}
                  // A Pokémon picked in another row can't be picked again.
                  choices={menus[side].choices.filter(({ name }) =>
                    chosen[side].every((other, i) => i === slot || other?.pokemon !== name),
                  )}
                  tera={tera}
                  onChoose={(picked) => {
                    choose(side, slot, picked);
                  }}
                />
              ))}
            </div>
          </div>
        ))}
        <span role="status" className="flex h-8 items-center text-xs text-muted">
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
  number,
  choices,
  tera,
  onChoose,
}: {
  /** Which row of its column it is. */
  number: number;
  choices: readonly Choice[];
  /** Its type is empty until one is picked. */
  tera?: Tera;
  onChoose: (tera: Tera | undefined) => void;
}) {
  const types = choices.find(({ name }) => name === tera?.pokemon)?.types ?? [];
  return (
    <div className="flex items-center gap-2">
      <select
        aria-label={`Tera Pokémon ${number}`}
        className={`${SELECT} w-44`}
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
        aria-label={`Tera type ${number}`}
        className={`${SELECT} w-28`}
        disabled={!tera}
        value={tera?.type ?? ""}
        onChange={(event) => {
          if (tera) onChoose({ ...tera, type: event.target.value });
        }}
      >
        <option value="">{tera ? "No Tera" : "Tera type"}</option>
        {types.map((type) => (
          <option key={type}>{type}</option>
        ))}
      </select>
    </div>
  );
}
