import { Sprite } from "@/components/sprite";
import { SIDES, type Side } from "@/components/team-label";
import { TypeBadge } from "@/components/type-badge";

/** A team's card on the facts tab, with its color along the top. */
export function TeamCard({
  side,
  title = SIDES[side].label,
  note,
  children,
}: {
  side: Side;
  /** The team's name, unless the card is about something else. */
  title?: string;
  note?: string;
  children: React.ReactNode;
}) {
  return (
    <article
      className={`overflow-hidden rounded-xl border border-t-[3px] border-border bg-surface ${SIDES[side].edge}`}
    >
      <header className="flex items-baseline justify-between border-b border-border bg-surface-2 px-4 py-2.5">
        <h3 className={`text-base font-bold ${SIDES[side].text}`}>{title}</h3>
        {note && <p className="text-xs text-muted">{note}</p>}
      </header>
      <div className="overflow-x-auto p-2">{children}</div>
    </article>
  );
}

/** A Pokémon's picture and name, for the start of a table row. */
export function PokemonName({
  name,
  sprite,
  tera,
}: {
  name: string;
  sprite: string;
  /** The type it has Terastallized into. */
  tera?: string;
}) {
  return (
    <span className="flex items-center gap-2 font-sans text-xs font-bold">
      <Sprite id={sprite} size={34} />
      {name}
      {tera && (
        <span className="flex items-center gap-1 text-[0.65rem] text-accent">
          Tera <TypeBadge type={tera} className="w-8 text-[0.6rem]" />
        </span>
      )}
    </span>
  );
}
