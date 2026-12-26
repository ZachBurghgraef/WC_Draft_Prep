/**
 * Who wins a 1v1, by the rules in `.scratch/player-skill/spec.md`: each side is judged on its own
 * lowest damage rolls against the other's highest, moves second in a speed tie, and every move hits
 * without a critical hit. The Win Bar and the other matchup stats are to use it too.
 *
 * Left out: drain and recoil, what an ability like Multiscale does to only the first hit, stat changes from attacks, weather, terrain and hazards.
 */

import type { Fighter, GameFormat } from "@/lib/format";

export type Contender = {
  /** With its health, boosts and status as they are now. */
  fighter: Fighter;
  moves: readonly string[];
};

/** Longer than any 1v1 that one side can win. */
const LONGEST = 100;

/** "toss-up": neither is sure to win, or neither can break through. */
export function winner(format: GameFormat, a: Contender, b: Contender): "a" | "b" | "toss-up" {
  if (surelyWins(format, a, b)) return "a";
  return surelyWins(format, b, a) ? "b" : "toss-up";
}

type Hit = { damage: number; first: boolean };

function hits(format: GameFormat, from: Contender, to: Contender, roll: "low" | "high"): Hit[] {
  const { hp = 1 } = to.fighter;
  const hurt = { ...to.fighter, hp: Math.min(hp, 0.99) };
  return from.moves.flatMap((name) => {
    const move = format.move(name);
    if (!move?.attack?.dependable) return [];
    const damage = format.damage(from.fighter, hurt, name)[roll];
    return [{ damage, first: move.traits.includes("priority") }];
  });
}

const strongest = (options: readonly Hit[]): Hit =>
  options.reduce((best, hit) => (hit.damage > best.damage ? hit : best), {
    damage: 0,
    first: false,
  });

function recovery(format: GameFormat, { moves }: Contender): number {
  return Math.max(0, ...moves.map((name) => format.move(name)?.heals ?? 0));
}

function surelyWins(format: GameFormat, me: Contender, foe: Contender): boolean {
  const mine = side(format, me, foe, "low");
  const theirs = side(format, foe, me, "high");
  const faster = format.speed(me.fighter) > format.speed(foe.fighter);

  for (let turn = 0; turn < LONGEST; turn++) {
    const iMove = mine.choose(theirs, faster);
    const theyMove = theirs.choose(mine, !faster);
    const meFirst = iMove.first === theyMove.first ? faster : iMove.first;
    const order = meFirst
      ? ([
          [mine, iMove, theirs],
          [theirs, theyMove, mine],
        ] as const)
      : ([
          [theirs, theyMove, mine],
          [mine, iMove, theirs],
        ] as const);
    for (const [user, move, target] of order) {
      user.hp = Math.min(1, user.hp + move.heals);
      target.hp -= move.damage;
      if (target.hp <= 0) return target === theirs;
    }
    for (const one of meFirst ? [mine, theirs] : [theirs, mine]) {
      one.hp = Math.min(1, one.hp + one.endOfTurn);
      if (one.hp <= 0) return one === theirs;
    }
  }
  // Nobody broke through. The one that heals wins if the other can't.
  return mine.heals > 0 && theirs.heals === 0;
}

function side(format: GameFormat, me: Contender, foe: Contender, roll: "low" | "high") {
  const options = hits(format, me, foe, roll);
  const attack = strongest(options);
  const quick = strongest(options.filter((hit) => hit.first));
  return {
    hp: me.fighter.hp ?? 1,
    endOfTurn: format.endOfTurn(me.fighter),
    heals: recovery(format, me),
    attack,
    /** Heals when it would otherwise go down and healing outpaces the hits. Uses priority to finish,
     * or when it would go down before it could act. */
    choose(against: { hp: number; attack: Hit }, faster: boolean) {
      const inDanger = against.attack.damage >= this.hp;
      if (quick.damage >= against.hp || (inDanger && !faster && quick.damage > 0)) {
        return { ...quick, heals: 0 };
      }
      const finishes = faster && attack.damage >= against.hp;
      // A slower Pokémon has to heal a turn early, before the hit that would finish it.
      const next = this.hp - against.attack.damage * (faster ? 1 : 2);
      if (this.heals > against.attack.damage && next <= 0 && !finishes) {
        return { damage: 0, first: false, heals: this.heals };
      }
      return { ...attack, heals: 0 };
    },
  };
}
