import { Sprite } from "@/components/sprite";

/** Green for better and red for worse, everywhere a swap is shown. A sign or a word always says the
 * same, for anyone who can't tell the colors apart. */
export const TONES = {
  better: "text-emerald-400",
  worse: "text-red-400",
  mixed: "text-accent",
  same: "text-muted",
};

/** The box behind a Pokémon that leaves the team, and one that joins. */
export const BOXES = {
  out: "border-red-400 bg-red-500/20",
  in: "border-emerald-400 bg-emerald-500/20",
};

const signed = (change: number) => (change < 0 ? `−${-change}` : `+${change}`);

/** How far a number moved, such as +12. Shows nothing if it didn't. */
export function Delta({
  change,
  lessIsBetter = false,
}: {
  change: number;
  lessIsBetter?: boolean;
}) {
  if (change === 0) return null;
  const better = change > 0 !== lessIsBetter;
  return (
    <span className={`font-semibold tabular-nums ${better ? TONES.better : TONES.worse}`}>
      {signed(change)}
    </span>
  );
}

/** A Pokémon on red with a minus if it leaves the team, or on green with a plus if it joins. */
export function SwapSprite({ id, side, size }: { id: string; side: "in" | "out"; size: number }) {
  return (
    <span className={`relative rounded-lg border ${BOXES[side]}`}>
      <Sprite id={id} size={size} />
      <span
        aria-hidden
        className={`absolute top-0 right-1 font-bold ${side === "in" ? TONES.better : TONES.worse}`}
      >
        {side === "in" ? "+" : "−"}
      </span>
    </span>
  );
}
