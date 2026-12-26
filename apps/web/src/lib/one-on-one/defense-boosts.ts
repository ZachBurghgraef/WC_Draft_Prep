import type { Fighter, GameFormat, StatId } from "@/lib/format";
import type { DefenseBoost, PlayedSet, PokemonCondition } from "@/lib/season/types";
import { winner, type Contender } from "./one-on-one";

const DEFENSES = ["def", "spd"];

/**
 * Whether a move like Iron Defense won its user the 1v1 against the Pokémon in front of it: it
 * didn't win with the boosts it had, and does with these. Both sides keep the health they had, so
 * the turn it took isn't counted. Moves that also raise another stat, like Bulk Up, never count.
 */
export function flipsMatchup(format: GameFormat, boost: DefenseBoost): boolean {
  const { user, foe } = boost;
  const move = format.move(boost.move);
  const species = format.species().find((s) => s.name === boost.user_set.species);
  if (!move || move.attack || !species) return false;
  const added = format.selfBoosts(move, species, user.tera ?? undefined);
  const stats = Object.keys(added) as StatId[];
  if (stats.length === 0 || stats.some((stat) => !DEFENSES.includes(stat))) return false;
  // How a sleeping Pokémon fights a 1v1 isn't settled (.scratch/player-skill/spec.md).
  if ([user, foe].some(({ status }) => status === "slp" || status === "frz")) return false;

  const after = { ...user, boosts: { ...user.boosts } };
  for (const stat of stats) {
    after.boosts[stat] = Math.min(6, (user.boosts[stat] ?? 0) + (added[stat] ?? 0));
  }
  const opponent = contender(format, boost.foe_set, foe);
  const wins = (as: PokemonCondition) =>
    winner(format, contender(format, boost.user_set, as), opponent) === "a";
  return !wins(user) && wins(after);
}

function contender(format: GameFormat, set: PlayedSet, now: PokemonCondition): Contender {
  const species = format.species().find((s) => s.name === set.species);
  const tera = now.tera ?? undefined;
  const fighter: Fighter = {
    species: species ? format.battleForm(species, tera).name : set.species,
    ability: set.ability,
    item: now.item_gone ? undefined : set.item,
    nature: set.nature || "Serious",
    evs: set.evs,
    boosts: now.boosts,
    tera,
    hp: now.hp,
    status: now.status ?? undefined,
  };
  return { fighter, moves: set.moves };
}
