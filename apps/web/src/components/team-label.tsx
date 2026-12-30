import type { Side } from "@/lib/prep/matchup";

export type { Side };

/** Names and colors for the two sides of a matchup. */
export const SIDES = {
  you: {
    label: "Your Roster",
    color: "bg-you",
    text: "text-you",
    edge: "border-t-you",
    tile: "border-you/35 bg-you/10",
  },
  opponent: {
    label: "Opponent",
    color: "bg-opponent",
    text: "text-opponent",
    edge: "border-t-opponent",
    tile: "border-opponent/35 bg-opponent/10",
  },
} as const satisfies Record<Side, Record<string, string>>;

export const BOTH_SIDES = ["you", "opponent"] as const satisfies readonly Side[];

export function Dot({ className }: { className: string }) {
  return <span className={`size-2 shrink-0 rounded-full ${className}`} aria-hidden />;
}

export function SideLabel({ side }: { side: Side }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <Dot className={SIDES[side].color} />
      {SIDES[side].label}
    </span>
  );
}
