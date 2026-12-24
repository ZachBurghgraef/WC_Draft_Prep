/** Names and colors for the two sides of a matchup. */
export const SIDES = {
  you: { label: "Your Roster", color: "bg-you" },
  opponent: { label: "Opponent", color: "bg-opponent" },
} as const;

export type Side = keyof typeof SIDES;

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
