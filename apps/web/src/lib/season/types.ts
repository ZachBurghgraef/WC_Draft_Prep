import type { components } from "@/lib/access/api-schema";

// The site's names for the API's answers. Their shapes come from the API itself: after changing a
// model there, run `npm run api-types`. What each field means is written next to the model.

type Schemas = components["schemas"];

/** An answer from a server that may be older than the site: these fields can be missing. */
type FromOlderServer<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;

// Seasons and Drafts (services/api/src/wcd_api/season/routes.py).

export type SeasonSettings = Schemas["SettingsBody"];
export type PoolSlot = Schemas["PoolSlotOut"];
export type Pool = Schemas["PoolOut"];
export type DraftStatus = Pool["draft_status"];
export type Season = Schemas["SeasonOut"];
export type SeasonAnswer = FromOlderServer<Season, "sign_ups" | "rules_fixed">;
/** One of a League's Seasons, for choosing between them. */
export type SeasonName = Schemas["SeasonName"];
export type TierEntry = Schemas["TierEntryOut"];
export type Board = Schemas["BoardOut"];
export type BoardAnswer = FromOlderServer<Board, "tera_captains">;
export type RosterPick = Schemas["RosterPick"];
export type DraftCoach = FromOlderServer<
  Schemas["DraftCoach"],
  "problems" | "upcoming" | "upcoming_captains" | "captain_changes_made" | "free_captains"
>;
export type DraftRoom = Omit<Schemas["RoomOut"], "coaches"> & { coaches: DraftCoach[] };
/** A Free Agent Trade. */
export type Trade = FromOlderServer<Schemas["TradeOut"], "starts_at">;
/** One time a Coach changed their Tera Captains after the Draft. */
export type CaptainChange = Schemas["CaptainChangeOut"];
export type Trades = FromOlderServer<Omit<Schemas["TradesOut"], "trades">, "captain_changes"> & {
  trades: Trade[];
};

/** A Pokémon with what the planner and draft room show about it. */
export interface DraftMon {
  id: string;
  name: string;
  /** Id of its picture on Showdown. */
  sprite: string;
  types: string[];
  /** What the Species Clause compares: formes of one Pokémon share it. */
  species: string;
  /** null: no Point Value, so it can't be drafted. */
  points: number | null;
  /** What it costs instead as a Tera Captain. null: it can't be one. */
  teraPoints: number | null;
  banned: boolean;
}

// The Schedule and standings (services/api/src/wcd_api/schedule/routes.py).

export type MatchResult = Schemas["ResultOut"];
export type ScheduledMatch = FromOlderServer<Schemas["MatchOut"], "late">;
/** What one of the two Coaches suggested, waiting for the other. */
export type MatchOffer = Schemas["OfferOut"];
/** A Match nobody has decided that an Admin should look at. */
export type MatchAlert = Schemas["MatchAlert"];
/** Some time a Coach is free, as two moments. */
export type TimeRange = Schemas["TimeRangeBody"];
export type Week = Omit<Schemas["WeekOut"], "matches"> & { matches: ScheduledMatch[] };
export type PoolStandings = Schemas["PoolStandings"];

// Battles and stats (services/api/src/wcd_api/battles/routes.py).

export type BattlePokemon = FromOlderServer<Schemas["BattlePokemon"], "saved_by_item">;
/** A Set as it was played on our own server. */
export type PlayedSet = NonNullable<BattlePokemon["set"]>;
export type BattleStats = Omit<Schemas["BattleStats"], "pokemon"> & { pokemon: BattlePokemon[] };
/** A finished Battle to watch again: the part of the API's answer that the site uses. */
export type SavedBattle = Pick<
  Schemas["BattleOut"],
  "p1_slot_id" | "p2_slot_id" | "spectator_view"
>;

/** One of the two players in a Battle. */
export type BattleSide = Schemas["ScrimmageStats"]["you"];
/** A scrimmage that just ended, which nothing saves, with each species' picture. The site adds those. */
export type ScrimmageStats = Schemas["ScrimmageStats"] & { sprites: Record<string, string> };

/** What a Pokémon did for one Coach over the Season. */
export type SeasonPokemon = FromOlderServer<Schemas["PokemonStatsOut"], "saved_by_item">;
/** How a Pokémon stood at one moment of a Battle. */
export type PokemonCondition = Schemas["PokemonCondition"];
/** A move that raised its user's defenses, in a Match on our own server. */
export type DefenseBoost = Schemas["DefenseBoostOut"];
