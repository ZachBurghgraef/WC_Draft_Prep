import { createGen9Singles } from "./gen9-singles";
import type { GameFormat } from "./types";

export type {
  Boosts,
  Fighter,
  FormatAttack,
  FormatMove,
  FormatSpecies,
  FormatType,
  GameFormat,
  GameType,
  MoveTrait,
  StatId,
} from "./types";

const factories: Record<string, () => GameFormat> = {
  "gen9-singles-6v6": createGen9Singles,
};

export const DEFAULT_FORMAT_ID = "gen9-singles-6v6";

const cache = new Map<string, GameFormat>();

/** Look up a format by id. Until Seasons exist (M1), callers use the default. */
export function getFormat(id: string = DEFAULT_FORMAT_ID): GameFormat {
  const factory = factories[id];
  if (!factory) throw new Error(`Unknown format ${JSON.stringify(id)}`);
  let format = cache.get(id);
  if (!format) {
    format = factory();
    cache.set(id, format);
  }
  return format;
}

export const formatIds = Object.keys(factories);
