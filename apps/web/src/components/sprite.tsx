import Image from "next/image";

/** A Pokémon's picture, loaded from Showdown. Always show or label its name nearby. */
export function Sprite({ id, size }: { id: string; size: number }) {
  return (
    <Image
      src={`https://play.pokemonshowdown.com/sprites/gen5/${id}.png`}
      alt=""
      width={size}
      height={size}
      unoptimized
      className="shrink-0 object-contain"
    />
  );
}
