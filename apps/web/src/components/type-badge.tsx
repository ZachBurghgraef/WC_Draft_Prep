/** Each type's short name and its color in the games. */
const TYPE_LOOKS: Record<string, { code: string; color: string } | undefined> = {
  Normal: { code: "NOR", color: "#9fa19f" },
  Fire: { code: "FIR", color: "#e62829" },
  Water: { code: "WTR", color: "#2980ef" },
  Electric: { code: "ELC", color: "#fac000" },
  Grass: { code: "GRS", color: "#3fa129" },
  Ice: { code: "ICE", color: "#3dcef3" },
  Fighting: { code: "FTG", color: "#ff8000" },
  Poison: { code: "PSN", color: "#9141cb" },
  Ground: { code: "GRD", color: "#915121" },
  Flying: { code: "FLY", color: "#81b9ef" },
  Psychic: { code: "PSY", color: "#ef4179" },
  Bug: { code: "BUG", color: "#91a119" },
  Rock: { code: "RCK", color: "#afa981" },
  Ghost: { code: "GHO", color: "#704170" },
  Dragon: { code: "DRG", color: "#5060e1" },
  Dark: { code: "DRK", color: "#624d4e" },
  Steel: { code: "STL", color: "#60a1b8" },
  Fairy: { code: "FRY", color: "#ef70ef" },
  Stellar: { code: "STE", color: "#40b5a5" },
};

/** A type's short name on its own color. Hovering gives the full name. */
export function TypeBadge({ type, className = "" }: { type: string; className?: string }) {
  const look = TYPE_LOOKS[type];
  return (
    <abbr
      title={type}
      className={`block rounded-tile border border-white/25 text-center font-mono font-bold text-white no-underline [text-shadow:0_1px_2px_rgb(0_0_0/0.9)] ${className}`}
      style={{ backgroundColor: look?.color }}
    >
      {look?.code ?? type.slice(0, 3).toUpperCase()}
    </abbr>
  );
}
