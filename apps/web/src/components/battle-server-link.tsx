const LOOK = "inline-block rounded bg-accent px-3 py-1.5 text-sm font-medium text-background";

// Plain links: next/link would prefetch them and spend the one-time ticket.

export function BattleServerLink() {
  return (
    <a href="/battle-server" target="_blank" className={LOOK}>
      Open the battle server
    </a>
  );
}

/** The only way into a Match on the Battle Server: it gives the Coach their Match Pass. */
export function PlayThisMatch({ seasonId, matchId }: { seasonId: number; matchId: number }) {
  return (
    <a href={`/battle-server?season=${seasonId}&match=${matchId}`} target="_blank" className={LOOK}>
      Play this match
    </a>
  );
}
