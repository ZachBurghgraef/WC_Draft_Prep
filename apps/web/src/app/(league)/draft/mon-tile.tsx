import { Sprite } from "@/components/sprite";
import { TypeBadge } from "@/components/type-badge";
import type { DraftMon } from "@/lib/season/types";
import { BOXES } from "./swap/delta";

/** A list of tiles that fits as many across as there's room for. */
export const TILE_GRID = "grid grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-2";

const pointsText = ({ points }: Pick<DraftMon, "points">) =>
  points === null ? "" : `${points} ${points === 1 ? "point" : "points"}`;

const captainText = ({ points, teraPoints }: DraftMon) => {
  if (points === null) return "";
  return teraPoints === null ? "Can't be Tera" : `${teraPoints} as Tera`;
};

/** A Pokémon's button in words. `refused` says why it can't be chosen. */
export function monLabel(mon: DraftMon, refused?: string): string {
  const { points, teraPoints, name, types } = mon;
  const captain =
    teraPoints === null ? "can't be a Tera Captain" : `${teraPoints} as a Tera Captain`;
  const prices = points === null ? [] : [pointsText(mon), captain];
  return [name, types.join(" and "), ...prices, refused].filter(Boolean).join(", ");
}

const captainLabel = ({ name, types, teraPoints }: DraftMon) =>
  [name, types.join(" and "), "Tera Captain", pointsText({ points: teraPoints })].join(", ");

/** What a Pokémon's tile shows. `note` takes the place of its points. A Tera Captain has only its
 * captain price, because that's the one its Coach pays. */
export function MonFace({
  mon,
  captain = false,
  note = captain ? pointsText({ points: mon.teraPoints }) : undefined,
}: {
  mon: DraftMon;
  note?: string;
  captain?: boolean;
}) {
  return (
    <>
      <Sprite id={mon.sprite} size={64} />
      <span className="flex flex-1 items-center leading-tight">{mon.name}</span>
      <span className="flex gap-1">
        {mon.types.map((t) => (
          <TypeBadge key={t} type={t} className="w-8 text-[0.6rem]" />
        ))}
      </span>
      <span className="text-muted tabular-nums">{note ?? pointsText(mon)}</span>
      {captain ? (
        <span className="font-medium text-accent">Tera Captain</span>
      ) : (
        !note && <span className="text-muted tabular-nums">{captainText(mon)}</span>
      )}
    </>
  );
}

const FACE = "flex h-full w-full flex-col items-center gap-1 rounded-lg border px-1 py-2 text-xs";

/** A Pokémon to choose. `refused` says why it can't be, in place of its points. */
export function MonButton({
  mon,
  captain = false,
  refused,
  disabled = false,
  pressed,
  leaving = false,
  onClick,
}: {
  mon: DraftMon;
  /** One of the Coach's Tera Captains. */
  captain?: boolean;
  refused?: string;
  disabled?: boolean;
  pressed?: boolean;
  /** Choosing it takes it off the team, so it turns red. */
  leaving?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled || refused !== undefined}
      aria-pressed={pressed}
      aria-label={captain ? captainLabel(mon) : monLabel(mon, refused)}
      onClick={onClick}
      className={`${FACE} text-center disabled:opacity-40 ${
        pressed
          ? leaving
            ? `${BOXES.out} font-bold ring-2 ring-red-400`
            : "border-accent bg-accent/10 font-bold ring-2 ring-accent"
          : "border-border bg-surface enabled:hover:bg-surface-2"
      }`}
    >
      <MonFace mon={mon} captain={captain} note={refused} />
    </button>
  );
}

/** A Pokémon already on a board, with a button to take it off and a box to make it a Tera
 * Captain. */
export function MonOnBoard({
  mon,
  captain,
  problem,
  noCaptain,
  onCaptain,
  onRemove,
}: {
  mon: DraftMon;
  captain: boolean;
  /** Why the Draft wouldn't allow it here. */
  problem?: string;
  /** Why it can't be a Tera Captain. */
  noCaptain?: string;
  /** Left out when there are no Tera Captains. */
  onCaptain?: (captain: boolean) => void;
  onRemove: () => void;
}) {
  return (
    <div
      className={`${FACE} relative bg-surface text-center ${problem ? "border-red-400" : "border-border"}`}
    >
      <MonFace mon={mon} captain={captain} />
      {onCaptain && (captain || mon.teraPoints !== null) && (
        <label
          title={noCaptain}
          className={`flex min-h-8 items-center gap-1 ${noCaptain ? "opacity-50" : ""}`}
        >
          <input
            type="checkbox"
            checked={captain}
            disabled={noCaptain !== undefined}
            aria-label={[
              `${mon.name} as a Tera Captain`,
              mon.teraPoints !== null && `for ${mon.teraPoints}`,
            ]
              .filter(Boolean)
              .join(", ")}
            onChange={(e) => onCaptain(e.target.checked)}
          />
          Tera
        </label>
      )}
      {problem && <span className="text-red-400">{problem}</span>}
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${mon.name}`}
        className="absolute top-0 right-0 h-8 w-8 text-base text-muted hover:text-foreground"
      >
        ×
      </button>
    </div>
  );
}
