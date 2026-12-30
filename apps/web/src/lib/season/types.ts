// The shapes of the API's season and draft answers (services/api/src/wcd_api/season/routes.py).

export interface SeasonSettings {
  roster_size: number;
  point_budget: number;
  pick_timer_seconds: number;
  tera_captains: number;
  tera_budget: number;
  /** Moves, abilities and items, by name. */
  battle_bans: string[];
  /** How many each Coach may make in the Season. */
  free_agent_trades: number;
  /** How many Tera Captains each Coach may change after the Draft. The site can be deployed before
   * the server sends this and the next one. */
  captain_changes?: number;
  /** Whether replacing a captain dropped in a trade leaves that number alone. */
  free_captain_replacement?: boolean;
  /** "2027-02-14", in the deadline's time zone. null: no last day is set yet. */
  last_trade_day: string | null;
  /** 0 is the day a week starts. */
  deadline_day: number;
  /** "23:59" */
  deadline_time: string;
  deadline_zone: string;
}

export type DraftStatus = "waiting" | "live" | "paused" | "done";

export interface PoolSlot {
  slot_id: number;
  label: string;
  coach_name: string | null;
}

export interface Pool {
  id: number;
  name: string;
  draft_at: string | null;
  draft_status: DraftStatus;
  order: PoolSlot[];
}

export interface Season {
  id: number;
  league_id: number;
  name: string;
  format_id: string;
  format_name: string;
  settings: SeasonSettings;
  tier_list_source: string;
  drafting_started: boolean;
  /** While its Drafts are running. Once they're all finished, an Admin can correct the rules. */
  rules_fixed: boolean;
  pools: Pool[];
  /** Coaches waiting for a Pool: all of them for an Admin, otherwise only yourself. Oldest first. */
  sign_ups: PoolSlot[];
  my_slot_id: number;
  my_pool_id: number | null;
}

/** One of a League's Seasons, for choosing between them. */
export interface SeasonName {
  id: number;
  name: string;
}

export interface TierEntry {
  species_id: string;
  name: string;
  points: number | null;
  tera_points: number | null;
  banned: boolean;
}

export interface Board {
  id: number;
  name: string;
  species: string[];
  /** Some of `species`. */
  tera_captains: string[];
}

export interface RosterPick {
  species_id: string;
  points: number;
  round: number;
  catch_up: boolean;
}

export interface DraftCoach {
  slot_id: number;
  name: string;
  /** After every Free Agent Trade, and with Tera Captains at their captain price. */
  points_left: number;
  owed: number;
  /** As drafted. */
  roster: RosterPick[];
  /** This week, with the Free Agent Trades that have started. */
  current: { species_id: string; points: number }[];
  tera_captains: string[];
  /** With every trade made, also those that start next week. Trades and Tera Captains are chosen
   * from these. The site can be deployed before the server sends them. */
  upcoming?: { species_id: string; points: number }[];
  upcoming_captains?: string[];
  /** Changes of Tera Captain that count against the Season's limit. The site can be deployed before
   * the server sends this and the next one. */
  captain_changes_made?: number;
  /** How many more they can name without using a change. */
  free_captains?: number;
  /** Why a finished Roster doesn't fit the Season's rules as they are now. The site can be
   * deployed before the server sends it. */
  problems?: string[];
}

export interface DraftRoom {
  pool_id: number;
  pool_name: string;
  draft_at: string | null;
  status: DraftStatus;
  version: number;
  seconds_left: number | null;
  pause_reason: string | null;
  can_finish: boolean;
  turn: { slot_id: number; round: number; picks_left: number } | null;
  up_next: number[];
  coaches: DraftCoach[];
  last_was_skip: boolean;
  my_slot_id: number;
  am_admin: boolean;
}

/** A Free Agent Trade. */
export interface Trade {
  slot_id: number;
  coach_name: string;
  /** Species ids. */
  dropped: string;
  added: string;
  at: string;
  /** The next week if it was made after a Weekly Deadline. The server may not send it yet. */
  starts_at?: string;
}

/** A Coach changing a Tera Captain after the Draft. */
export interface CaptainChange {
  slot_id: number;
  coach_name: string;
  /** Species ids. null: the place was empty, or was left empty. */
  dropped: string | null;
  added: string | null;
  at: string;
  /** The next week if it was made after a Weekly Deadline. */
  starts_at: string;
}

export interface Trades {
  /** Whether Coaches can still make them. */
  open: boolean;
  /** Newest first. */
  trades: Trade[];
  /** Newest first, without captains dropped in a trade. The server may not send them yet. */
  captain_changes?: CaptainChange[];
}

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

export interface MatchResult {
  result: "battle" | "forfeit" | "double-forfeit" | "admin";
  /** null after a Double Forfeit. */
  winner_slot_id: number | null;
  margin: number;
}

export interface ScheduledMatch {
  id: number;
  slot_a_id: number;
  slot_b_id: number;
  /** null until the Coaches agree a time. */
  plays_at: string | null;
  postponements: number;
  result: MatchResult | null;
  battle_id: number | null;
  /** What one of the two Coaches suggested, waiting for the other. Only they see it. */
  offer: MatchOffer | null;
  /** Whether an Admin can enter a Forfeit now. */
  may_forfeit: boolean;
  /** Who said they'll be late or can't make it. Only the two Coaches and Admins see it, and an
   * older server doesn't send it. */
  late?: number[];
}

export interface MatchOffer {
  /** Whose suggestion it is. */
  slot_id: number;
  /** null: a Postponement. */
  plays_at: string | null;
}

/** A Match nobody has decided that an Admin should look at. */
export interface MatchAlert {
  match_id: number;
  kind: "no-show" | "may-force-forfeit" | "unplayed-after-catch-up";
  /** The Coaches it's about. */
  slot_ids: number[];
}

/** Some time a Coach is free, as two moments. */
export interface TimeRange {
  start: string;
  end: string;
}

export interface Week {
  number: number;
  kind: "regular" | "rivalry" | "catch-up";
  /** "2027-01-04", in the deadline's time zone. */
  starts_on: string;
  /** The Weekly Deadline for Availability. */
  deadline: string;
  /** Availability is for between the deadline and this. */
  ends_at: string;
  /** The week we're in. Before the Season begins, none is. */
  current: boolean;
  /** A Rivalry Week that hasn't begun. Only Admins see more than the Matches postponed into it. */
  hidden: boolean;
  matches: ScheduledMatch[];
}

export interface PoolStandings {
  pool_id: number;
  pool_name: string;
  /** In order. Coaches who are level on everything share a rank. */
  rows: {
    slot_id: number;
    name: string;
    rank: number;
    wins: number;
    losses: number;
    differential: number;
  }[];
}

// Battles and stats (services/api/src/wcd_api/battles/routes.py).

/** A Set as it was played on our own server. */
export interface PlayedSet {
  species: string;
  ability: string;
  item: string;
  moves: string[];
  nature: string;
  evs: Record<string, number>;
  ivs: Record<string, number>;
  level: number;
  /** Only a Tera Captain has one. */
  tera_type: string | null;
}

export interface BattlePokemon {
  slot_id: number | null;
  species_id: string;
  kos: number;
  /** From poison, hazards and the like. Not in `kos`. */
  indirect_kos: number;
  fainted: boolean;
  /** % of max HP. */
  damage_dealt: number;
  damage_taken: number;
  switches_in: number;
  /** % of max HP lost to the opponent's move as it switched in. */
  absorbed: number;
  /** The part of `absorbed` it only survived because of an item, such as Focus Sash. */
  saved_by_item: number;
  /** % of max HP, teammates it healed included. */
  healed: number;
  /** Times it gave an opponent one. */
  statuses: number;
  /** From its poison, burns, Leech Seed and Curse. */
  status_damage: number;
  hazard_damage: number;
  /** By opponents, to its paralysis, sleep or freeze. */
  turns_lost: number;
  /** "move: Knock Off" to the turn it was first shown. */
  revealed: Record<string, number>;
  /** null for a Match played on the main Showdown site. */
  set: PlayedSet | null;
}

export interface BattleStats {
  id: number;
  match_id: number | null;
  p1_slot_id: number | null;
  p2_slot_id: number | null;
  played_at: string;
  /** On the main Showdown site. null for a Match on our own server. */
  replay_id: string | null;
  pokemon: BattlePokemon[];
}

/** A finished Battle to watch again. The API's answer has more; this is what the site uses. */
export interface SavedBattle {
  p1_slot_id: number | null;
  p2_slot_id: number | null;
  /** Showdown's log as an onlooker saw it, with "p1" and "p2" for the players. */
  spectator_view: string;
}

/** What a Pokémon did for one Coach over the Season. */
export interface SeasonPokemon {
  slot_id: number | null;
  species_id: string;
  battles: number;
  kos: number;
  indirect_kos: number;
  faints: number;
  damage_dealt: number;
  damage_taken: number;
  switches_in: number;
  /** % of max HP lost to the opponent's move as it switched in. */
  absorbed: number;
  /** The part of `absorbed` it only survived because of an item, such as Focus Sash. */
  saved_by_item: number;
  /** % of max HP, teammates it healed included. */
  healed: number;
  /** Times it gave an opponent one. */
  statuses: number;
  /** From its poison, burns, Leech Seed and Curse. */
  status_damage: number;
  hazard_damage: number;
  /** By opponents, to its paralysis, sleep or freeze. */
  turns_lost: number;
}

/** How a Pokémon stood at one moment of a Battle. */
export interface PokemonCondition {
  /** From 0 to 1. */
  hp: number;
  boosts: Partial<Record<string, number>>;
  /** "brn" */
  status: string | null;
  tera: string | null;
  item_gone: boolean;
}

/** A move that raised its user's defenses, in a Match on our own server. */
export interface DefenseBoost {
  battle_id: number;
  slot_id: number | null;
  species_id: string;
  turn: number;
  move: string;
  /** Both as they were before the move. */
  user: PokemonCondition;
  foe: PokemonCondition;
  user_set: PlayedSet;
  foe_set: PlayedSet;
}
