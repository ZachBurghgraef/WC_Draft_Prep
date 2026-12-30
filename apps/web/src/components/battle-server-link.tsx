export function BattleServerLink() {
  // A plain link: next/link would prefetch it and spend the one-time ticket.
  return (
    <a href="/battle-server" target="_blank" className="btn-main inline-block text-sm">
      Open the battle server
    </a>
  );
}
