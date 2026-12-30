import "server-only";
import { Dex, toID } from "@pkmn/dex";
import { Generations, type Move, type Specie } from "@pkmn/data";
import { calculate, Move as CalcMove, Pokemon, type State } from "@smogon/calc";
import type {
  Boosts,
  Fighter,
  FormatAttack,
  FormatMove,
  FormatSpecies,
  FormatType,
  GameFormat,
  MoveTrait,
  StatId,
} from "./types";

/**
 * Abilities that change what an attacking type does to their Pokémon. Showdown keeps these as
 * code, not data, so they are listed here.
 */
const TYPE_ABILITIES: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  "Dry Skin": { Water: 0 },
  "Earth Eater": { Ground: 0 },
  "Flash Fire": { Fire: 0 },
  Heatproof: { Fire: 0.5 },
  Levitate: { Ground: 0 },
  "Lightning Rod": { Electric: 0 },
  "Motor Drive": { Electric: 0 },
  "Purifying Salt": { Ghost: 0.5 },
  "Sap Sipper": { Grass: 0 },
  "Storm Drain": { Water: 0 },
  "Thick Fat": { Fire: 0.5, Ice: 0.5 },
  "Volt Absorb": { Electric: 0 },
  "Water Absorb": { Water: 0 },
  "Water Bubble": { Fire: 0.5 },
  "Well-Baked Body": { Fire: 0 },
};

/** Abilities that take a quarter off super effective hits. */
const SOFTENING_ABILITIES = ["Filter", "Prism Armor", "Solid Rock"];

function moveTraits(move: Move): MoveTrait[] {
  const attack = move.category !== "Status";
  // Typed as always there, but moves without extra effects have none.
  const effects = (move as Partial<Move>).secondaries ?? [];
  const always = effects.filter((e) => (e.chance ?? 100) === 100);
  const ownBoosts = [
    move.self?.boosts,
    move.selfBoost?.boosts,
    ...effects.filter((e) => (e.chance ?? 100) >= 50).map((e) => e.self?.boosts),
  ];
  const lowers = (stat: "atk" | "spa" | "spe") => always.some((e) => (e.boosts?.[stat] ?? 0) < 0);
  const traits: Record<MoveTrait, boolean> = {
    priority: attack && move.priority > 0,
    boosting: attack && ownBoosts.some((b) => Object.values(b ?? {}).some((n) => n > 0)),
    weakening: attack && (lowers("atk") || lowers("spa")),
    slowing: lowers("spe") || (move.target !== "self" && (move.boosts?.spe ?? 0) < 0),
  };
  return (Object.keys(traits) as MoveTrait[]).filter((trait) => traits[trait]);
}

/** Moves that raise their user's stats through code, which Showdown's data doesn't show. */
const CODED_BOOSTS: Readonly<Record<string, Boosts | undefined>> = {
  "Belly Drum": { atk: 6 },
  Curse: { atk: 1, def: 1 },
  "Electro Shot": { spa: 1 },
  "Meteor Beam": { spa: 1 },
  Stockpile: { def: 1, spd: 1 },
  "Take Heart": { spa: 1, spd: 1 },
  "Tidy Up": { atk: 1, spe: 1 },
};

/** Who a status move raises the stats of, if that includes its user. */
const TARGETS_USER = ["self", "allies"];

/** Moves that only work in some situations. Showdown keeps the conditions as code, not data. */
const SITUATIONAL_MOVES = [
  "Belch",
  "Dream Eater",
  "Electro Ball",
  "Fake Out",
  "First Impression",
  "Fling",
  "Focus Punch",
  "Gyro Ball",
  "Last Resort",
  "Snore",
  "Spit Up",
  "Steel Roller",
  "Sucker Punch",
  "Synchronoise",
  "Thunderclap",
  "Upper Hand",
];

function toAttack(move: Move): FormatAttack | null {
  if (move.category === "Status") return null;
  const hits = typeof move.multihit === "number" ? [move.multihit] : (move.multihit ?? [1]);
  const [fewest = 1, most = fewest] = hits;
  const accuracy = move.accuracy === true ? 100 : move.accuracy;
  const special = move.category === "Special";
  const { charge, recharge, futuremove } = move.flags;
  return {
    type: move.type,
    category: move.category,
    power: move.basePower,
    // Moves such as Triple Axel check their accuracy again for each hit.
    accuracy: move.multiaccuracy ? Math.round(100 * (accuracy / 100) ** most) : accuracy,
    hits: [fewest, most],
    attackStat: move.overrideOffensiveStat ?? (special ? "spa" : "atk"),
    defenseStat: move.overrideDefensiveStat ?? (special ? "spd" : "def"),
    dependable: !(
      [charge, recharge, futuremove].some(Boolean) ||
      move.selfdestruct ||
      move.ohko ||
      // Foul Play hits with the target's Attack, which its Coach can lower.
      move.overrideOffensivePokemon === "target" ||
      SITUATIONAL_MOVES.includes(move.name)
    ),
  };
}

/**
 * Forms that species take in battle: on entering, and on Terastallizing. Showdown keeps when they
 * change as code, not data.
 */
const BATTLE_FORMS: Readonly<Record<string, { entry?: string; tera: string } | undefined>> = {
  Ogerpon: { tera: "Ogerpon-Teal-Tera" },
  "Ogerpon-Cornerstone": { tera: "Ogerpon-Cornerstone-Tera" },
  "Ogerpon-Hearthflame": { tera: "Ogerpon-Hearthflame-Tera" },
  "Ogerpon-Wellspring": { tera: "Ogerpon-Wellspring-Tera" },
  Terapagos: { entry: "Terapagos-Terastal", tera: "Terapagos-Stellar" },
};

function toFormatSpecies(s: Specie): FormatSpecies {
  return {
    id: s.id,
    name: s.name,
    num: s.num,
    sprite: toID(s.baseSpecies) + (s.forme && `-${toID(s.forme)}`),
    types: [...s.types],
    baseStats: { ...s.baseStats },
    abilities: Object.values(s.abilities).filter((a): a is string => Boolean(a)),
    evos: s.evos ?? [],
    requiredItem: s.requiredItem ?? s.requiredItems?.[0] ?? null,
    // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing -- Showdown says "" for none
    prevo: s.prevo || null,
    tier: s.tier,
    isNonstandard: s.isNonstandard ?? null,
  };
}

function toCalc({ species, tera, hp = 1, status, ...set }: Fighter) {
  const pokemon = new Pokemon(9, species, {
    ...set,
    teraType: tera as State.Pokemon["teraType"],
    status: status as State.Pokemon["status"],
  });
  pokemon.originalCurHP = Math.max(1, Math.round(hp * pokemon.maxHP()));
  return pokemon;
}

/** Recovery whose amount Showdown keeps as code, because weather changes it. This is without any. */
const CODED_RECOVERY: Readonly<Record<string, number | undefined>> = {
  Moonlight: 0.5,
  "Morning Sun": 0.5,
  "Shore Up": 0.5,
  Synthesis: 0.5,
};

/** What a status takes each turn. Bad poison gets worse, so this is its first few turns' average. */
const STATUS_DAMAGE: Readonly<Record<string, number | undefined>> = {
  brn: 1 / 16,
  psn: 1 / 8,
  tox: 1 / 8,
};

function toFormatMove(move: Move): FormatMove {
  const [healed, outOf = 1] = move.heal ?? [];
  return {
    name: move.name,
    type: move.type,
    description: move.shortDesc || move.desc,
    traits: moveTraits(move),
    attack: toAttack(move),
    heals: healed ? healed / outOf : CODED_RECOVERY[move.name],
  };
}

/**
 * Gen 9 6v6 singles, backed by Showdown's data (@pkmn/dex). The only format that ships.
 * Data is read lazily and cached, so importing this module is cheap.
 */
export function createGen9Singles(): GameFormat {
  const gen = new Generations(Dex).get(9);
  let species: FormatSpecies[] | undefined;
  let types: FormatType[] | undefined;
  let moves: FormatMove[] | undefined;
  let berries: Map<string, string> | undefined;
  /** Ids of the moves each species can have. */
  const learnsets = new Map<string, Promise<ReadonlySet<string>>>();

  return {
    id: "gen9-singles-6v6",
    name: "[Gen 9] 6v6 Singles",
    gen: 9,
    gameType: "singles",
    teamSize: 6,
    species() {
      species ??= Array.from(gen.species).map((own) => {
        const entry = BATTLE_FORMS[own.name]?.entry;
        const form = entry && gen.species.get(entry);
        return { ...toFormatSpecies(own), ...(form && { baseStats: { ...form.baseStats } }) };
      });
      return species;
    },
    types() {
      // "Stellar" is a Tera-only type with no defensive matchups.
      types ??= Array.from(gen.types)
        .filter((t) => t.name !== "Stellar")
        .map((t) => ({ id: t.id, name: t.name, effectiveness: { ...t.effectiveness } }));
      return types;
    },
    moves() {
      moves ??= Array.from(gen.moves).map(toFormatMove);
      return moves;
    },
    move(name) {
      const move = gen.moves.get(name);
      return move && toFormatMove(move);
    },
    async learns(name, move) {
      let learnable = learnsets.get(name);
      if (!learnable) {
        // Moves from older games don't come along to Scarlet and Violet.
        learnable = gen.learnsets
          .learnable(name, "Paldea")
          .then((all) => new Set(Object.keys(all ?? {})));
        learnsets.set(name, learnable);
      }
      return (await learnable).has(toID(move));
    },
    withAbility(ability, attackingType, multiplier) {
      // Terapagos resists everything it isn't immune to while its health is full.
      if (ability === "Tera Shell") return multiplier === 0 ? 0 : 0.5;
      if (multiplier > 1 && SOFTENING_ABILITIES.includes(ability)) return multiplier * 0.75;
      return multiplier * (TYPE_ABILITIES[ability]?.[attackingType] ?? 1);
    },
    teraTypes(name) {
      // Ogerpon and Terapagos can each only have one.
      const only = gen.dex.species.get(name).requiredTeraType;
      return only ? [only] : Array.from(gen.types, (t) => t.name);
    },
    typesWithTera({ types: own }, tera) {
      // A Stellar Pokémon keeps defending with its own types.
      if (!tera || tera === "Stellar") return { stab: own, defending: own };
      return { stab: [...new Set([...own, tera])], defending: [tera] };
    },
    battleForm(own, tera) {
      const forms = BATTLE_FORMS[own.name];
      const name = tera ? forms?.tera : forms?.entry;
      const form = name && gen.species.get(name);
      return form ? toFormatSpecies(form) : own;
    },
    attackOf({ name, attack }, user, tera) {
      if (!attack) return attack;
      if (name === "Ivy Cudgel" && user.name.startsWith("Ogerpon")) {
        // Its mask's type, or Grass without one.
        return { ...attack, type: user.types[1] ?? attack.type };
      }
      const starstorm = name === "Tera Starstorm" && user.name === "Terapagos-Stellar";
      if (!tera || !(name === "Tera Blast" || starstorm)) return attack;
      const physical = user.baseStats.atk > user.baseStats.spa;
      return {
        ...attack,
        type: tera,
        category: physical ? "Physical" : "Special",
        power: name === "Tera Blast" && tera === "Stellar" ? 100 : attack.power,
        attackStat: physical ? "atk" : "spa",
        defenseStat: physical ? "def" : "spd",
      };
    },
    selfBoosts({ name }, user, tera) {
      // A Ghost type's Curse hurts the target instead.
      const types = tera && tera !== "Stellar" ? [tera] : user.types;
      if (name === "Curse" && types.includes("Ghost")) return {};
      const coded = CODED_BOOSTS[name];
      const move = gen.moves.get(name);
      if (coded || !move) return coded ?? {};
      const always = ((move as Partial<Move>).secondaries ?? []).filter(
        (effect) => (effect.chance ?? 100) === 100,
      );
      const boosts: Boosts = {};
      for (const own of [
        move.self?.boosts,
        move.selfBoost?.boosts,
        ...always.map((effect) => effect.self?.boosts),
        move.category === "Status" && TARGETS_USER.includes(move.target) ? move.boosts : undefined,
      ]) {
        for (const [stat, stages] of Object.entries(own ?? {})) {
          // Accuracy and evasion aren't stats the site shows.
          if (stages > 0 && stat in user.baseStats) boosts[stat as StatId] = stages;
        }
      }
      return boosts;
    },
    resistBerry(type) {
      berries ??= new Map(
        Array.from(gen.items).flatMap((item) => {
          const halved = /^Halves damage taken from a (?:supereffective )?(\w+)-type attack/.exec(
            item.desc,
          );
          return halved?.[1] ? [[halved[1], item.name] as const] : [];
        }),
      );
      return berries.get(type);
    },
    damage(attacker, target, moveName) {
      const multihit = gen.moves.get(moveName)?.multihit;
      const range = typeof multihit === "number" ? [multihit] : multihit;
      const hits = attacker.ability === "Skill Link" ? range?.at(-1) : range?.[0];
      const defender = toCalc(target);
      const move = new CalcMove(9, moveName, {
        hits,
        // Stellar only strengthens the first move of each type.
        isStellarFirstUse: attacker.tera === "Stellar",
      });
      const [low, high] = calculate(9, toCalc(attacker), defender, move).range();
      return { low: low / defender.maxHP(), high: high / defender.maxHP() };
    },
    speed(fighter) {
      const pokemon = toCalc(fighter);
      // The calculator works out Speed on the way to any damage.
      return calculate(9, pokemon, pokemon, new CalcMove(9, "Tackle")).attacker.stats.spe;
    },
    endOfTurn({ species, tera, item, ability, status = "" }) {
      const types = tera && tera !== "Stellar" ? [tera] : (gen.species.get(species)?.types ?? []);
      const fed = item === "Leftovers" || (item === "Black Sludge" && types.includes("Poison"));
      const heals = fed ? 1 / 16 : 0;
      const poisoned = status === "psn" || status === "tox";
      if (ability === "Poison Heal" && poisoned) return heals + 1 / 8;
      return ability === "Magic Guard" ? heals : heals - (STATUS_DAMAGE[status] ?? 0);
    },
    calcStat(stat, base, evs, nature) {
      return gen.stats.calc(stat, base, 31, evs, 100, nature ? gen.natures.get(nature) : undefined);
    },
  };
}
