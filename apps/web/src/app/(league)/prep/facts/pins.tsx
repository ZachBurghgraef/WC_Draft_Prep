"use client";

import { useState } from "react";
import { Sprite } from "@/components/sprite";
import { BOTH_SIDES, SideLabel, SIDES, type Side } from "@/components/team-label";
import { TypeBadge } from "@/components/type-badge";
import type { Pin } from "@/lib/prep/pins";
import type { ShownThreat, TeraEffect } from "@/lib/prep/threats";
import { SectionHeading } from "../section-heading";
import { MoveButton } from "./move-dialog";
import { PokemonName, TeamCard } from "./team-card";

const OTHER: Record<Side, Side> = { you: "opponent", opponent: "you" };

export type Pinner = Pick<
  ShownThreat,
  "name" | "sprite" | "tera" | "targets" | "pinless" | "effect"
>;

/** Every knockout a chosen Pokémon can force, with the other Roster stacked below it. */
export function Pins(threats: Record<Side, readonly Pinner[]>) {
  const [chosen, setChosen] = useState<{ side: Side; name?: string }>({ side: "you" });
  const { side } = chosen;
  const pinner = threats[side].find(({ name }) => name === chosen.name) ?? threats[side][0];
  return (
    <section>
      <SectionHeading eyebrow="Forced knockouts" title="Pins">
        <p className="max-w-xl text-right">
          If it lands, one hit always knocks out from full health, even at the target&apos;s
          bulkiest. A Focus Sash or another Tera could still save it, and Speed isn&apos;t counted.
          Click a move for the set behind it, or to add it to yours
        </p>
      </SectionHeading>
      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        {BOTH_SIDES.map((team) => (
          <fieldset key={team} className="min-w-0">
            <legend className="mb-1.5 text-xs text-muted">
              <SideLabel side={team} />
            </legend>
            <div className="grid grid-cols-8 gap-1">
              {threats[team].map((option) => (
                <PickButton
                  key={option.name}
                  side={team}
                  option={option}
                  picked={team === side && option === pinner}
                  onPick={() => setChosen({ side: team, name: option.name })}
                />
              ))}
            </div>
          </fieldset>
        ))}
      </div>
      {pinner && <PinStack key={`${side}-${pinner.name}`} side={side} pinner={pinner} />}
    </section>
  );
}

function PickButton({
  side,
  option: { name, sprite, targets },
  picked,
  onPick,
}: {
  side: Side;
  option: Pinner;
  picked: boolean;
  onPick: () => void;
}) {
  const reached = targets.filter(({ pins }) => pins.length > 0).length;
  return (
    <button
      type="button"
      aria-pressed={picked}
      aria-label={`${name}, has a Pin on ${reached} of ${targets.length}`}
      title={`${name} has a Pin on ${reached} of ${targets.length}`}
      onClick={onPick}
      className={`flex flex-col items-center rounded-lg border py-1 text-xs ${
        picked
          ? `font-bold ring-2 ring-accent ${SIDES[side].tile}`
          : "border-border bg-surface text-muted hover:bg-surface-2"
      }`}
    >
      <Sprite id={sprite} size={40} />
      <span className="font-mono text-[0.65rem]">
        {reached}/{targets.length}
      </span>
    </button>
  );
}

function PinStack({ side, pinner }: { side: Side; pinner: Pinner }) {
  const { name, tera, targets, pinless, effect } = pinner;
  const moves = new Set(targets.flatMap(({ pins }) => pins.map((pin) => pin.move))).size;
  return (
    <TeamCard
      side={side}
      title={tera ? `${name}, Tera ${tera}` : name}
      note={`${moves} of its ${moves + pinless.length} attacks are a Pin on someone`}
    >
      <table aria-label={`${name}'s Pins`} className="w-full text-left text-xs">
        <tbody>
          {targets.map((target) => (
            <tr key={target.name} className="border-b border-border">
              <th scope="row" className={`w-44 border px-3 py-1 ${SIDES[OTHER[side]].tile}`}>
                <PokemonName name={target.name} sprite={target.sprite} tera={target.tera} />
              </th>
              <td className="px-2 py-1.5">
                {target.pins.length === 0 ? (
                  <span className="text-muted">No Pins</span>
                ) : (
                  <ul className="flex flex-wrap gap-1">
                    {target.pins.map((pin) => (
                      <PinChip
                        key={pin.move}
                        side={side}
                        attacker={pinner}
                        target={target}
                        pin={pin}
                        gained={effect?.targets[target.name]?.gained.includes(pin.move) ?? false}
                      />
                    ))}
                  </ul>
                )}
                <LostPins lost={effect?.targets[target.name]?.lost ?? []} />
              </td>
            </tr>
          ))}
          {pinless.length > 0 && (
            <tr>
              <th scope="row" className="px-3 py-2 align-top text-muted">
                Attacks with no Pins
              </th>
              <td className="px-2 py-2">
                <ul className="flex flex-wrap gap-x-3 gap-y-1 text-muted">
                  {pinless.map((move) => (
                    <li key={move.name} className="flex items-center gap-1">
                      <TypeBadge type={move.type} className="w-8 text-[0.6rem]" />
                      <MoveButton
                        clicked={{
                          side,
                          pokemon: name,
                          move: move.name,
                          type: move.type,
                          facts: ["It isn't a Pin on anyone on the other team."],
                        }}
                      />
                    </li>
                  ))}
                </ul>
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </TeamCard>
  );
}

/** The moves that Terastallizing stopped from being a Pin. */
function LostPins({ lost }: { lost: TeraEffect["targets"][string]["lost"] }) {
  if (lost.length === 0) return null;
  return (
    <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.65rem] text-muted">
      Lost to Tera:
      {lost.map(({ name, type }) => (
        <span key={name} className="flex items-center gap-1 line-through">
          <TypeBadge type={type} className="w-8 text-[0.6rem]" />
          {name}
        </span>
      ))}
    </p>
  );
}

function PinChip({
  side,
  attacker,
  target,
  pin,
  gained,
}: {
  side: Side;
  attacker: Pinner;
  target: Pinner["targets"][number];
  pin: Pin;
  /** Whether it is only a Pin because of Tera. */
  gained: boolean;
}) {
  const { move, type, item, accuracy, low, high, safer } = pin;
  return (
    <li
      className={`rounded-md border px-1.5 py-1 whitespace-nowrap ${SIDES[side].tile} ${gained ? "ring-1 ring-accent" : ""}`}
    >
      <span className="flex items-center gap-1 font-bold">
        <TypeBadge type={type} className="w-8 text-[0.6rem]" />
        <MoveButton
          clicked={{
            side,
            pokemon: attacker.name,
            move,
            type,
            facts: explainPin(attacker, target, pin),
            safer: safer?.move,
          }}
        />
        {accuracy < 100 && <span className="font-normal text-accent">{accuracy}%</span>}
        {gained && <span className="text-[0.6rem] text-accent">New with Tera</span>}
      </span>
      <span className="block text-[0.65rem] text-muted">
        {item ?? "Any item"} · {low}–{high}%
      </span>
      {safer && (
        <span className="block text-[0.65rem]">
          or {safer.move}
          {safer.accuracy < 100 && ` (hits ${safer.accuracy}%)`}: {safer.low}–{safer.high}%
        </span>
      )}
    </li>
  );
}

function explainPin(
  { name, tera }: Pinner,
  { name: targetName, tera: targetTera }: Pinner["targets"][number],
  pin: Pin,
) {
  const { safer } = pin;
  const target = targetTera ? `Tera ${targetTera} ${targetName}` : targetName;
  const set = [
    tera && `Tera ${tera}`,
    pin.nature,
    pin.evs,
    pin.item ?? "any item",
    pin.ability,
  ].filter(Boolean);
  return [
    `${name}'s set: ${set.join(", ")}.`,
    `Takes ${pin.low} to ${pin.high}% of ${target}'s health.`,
    ...(pin.accuracy < 100 ? [`Hits ${pin.accuracy}% of the time.`] : []),
    ...(safer
      ? [
          `${safer.move} hits ${safer.accuracy}% of the time and takes ${safer.low} to ${safer.high}%${safer.low >= 100 ? "" : ", so it doesn't always knock out"}.`,
        ]
      : pin.accuracy < 100
        ? [`It has no more accurate ${pin.type} attack.`]
        : []),
    pin.brokenBy.length > 0
      ? `${target} can survive with: ${pin.brokenBy.join(", ")}.`
      : "No berry, item or single boost saves it.",
  ];
}
