import type { FormatSpecies, FormatType, GameFormat } from "@/lib/format";

/** Four types with a few matchups, enough for coverage and chart tests. */
export const FAKE_TYPES: FormatType[] = [
  { id: "fire", name: "Fire", effectiveness: { Fire: 0.5, Grass: 2, Water: 0.5 } },
  { id: "grass", name: "Grass", effectiveness: { Fire: 0.5, Grass: 0.5, Water: 2 } },
  { id: "water", name: "Water", effectiveness: { Fire: 2, Grass: 0.5, Water: 0.5 } },
  { id: "normal", name: "Normal", effectiveness: { Ghost: 0 } },
  { id: "ghost", name: "Ghost", effectiveness: { Normal: 0, Ghost: 2 } },
];

const stats = (n: number) => ({ hp: n, atk: n, def: n, spa: n, spd: n, spe: n });

export function fakeSpecies(overrides: Partial<FormatSpecies> & { name: string }): FormatSpecies {
  return {
    id: overrides.name.toLowerCase().replace(/[^a-z0-9]/g, ""),
    num: 0,
    sprite: overrides.name.toLowerCase(),
    types: ["Normal"],
    baseStats: stats(50),
    abilities: [],
    evos: [],
    requiredItem: null,
    prevo: null,
    tier: "OU",
    isNonstandard: null,
    ...overrides,
  };
}

export const FAKE_SPECIES: FormatSpecies[] = [
  fakeSpecies({ name: "Squirtle", num: 7, types: ["Water"], tier: "LC" }),
  fakeSpecies({ name: "Charmander", num: 4, types: ["Fire"], tier: "LC", evos: ["Charmeleon"] }),
  fakeSpecies({ name: "Charmeleon", num: 5, types: ["Fire"], tier: "NFE", prevo: "Charmander" }),
  fakeSpecies({ name: "Missingno", num: 0, isNonstandard: "Custom" }),
  fakeSpecies({ name: "Glitchmon", num: 0, tier: "Illegal" }),
];

/**
 * A tiny in-memory format for tests. Pass overrides to model other generations or battle
 * shapes without touching Showdown's data.
 */
export function fakeFormat(overrides: Partial<GameFormat> = {}): GameFormat {
  return {
    id: "fake",
    name: "[Fake] Test Format",
    gen: 0,
    gameType: "singles",
    teamSize: 6,
    species: () => FAKE_SPECIES,
    types: () => FAKE_TYPES,
    moves: () => [],
    move: (name) => ({
      name,
      type: "Normal",
      description: `Uses ${name}.`,
      traits: [],
      attack: null,
    }),
    learns: () => Promise.resolve(false),
    teraTypes: () => [],
    typesWithTera: ({ types }) => ({ stab: types, defending: types }),
    battleForm: (species) => species,
    attackOf: ({ attack }) => attack,
    selfBoosts: () => ({}),
    resistBerry: () => undefined,
    damage: () => ({ low: 0, high: 0 }),
    speed: () => 100,
    endOfTurn: () => 0,
    withAbility: (_ability, _type, multiplier) => multiplier,
    // Easy to work out by hand: EVs add up to 63, and any nature adds 10%.
    calcStat: (_stat, base, evs, nature) =>
      Math.floor((base * 2 + Math.floor(evs / 4)) * (nature ? 1.1 : 1)),
    ...overrides,
  };
}
