export function BattleServerLink() {
  // A plain link: next/link would prefetch it and spend the one-time ticket.
  return (
    <a
      href="/battle-server"
      target="_blank"
      className="inline-block rounded bg-accent px-3 py-1.5 text-sm font-medium text-background"
    >
      Open the battle server
    </a>
  );
}
