import type { DraftCoach, DraftRoom } from "./types";

type Picks = { speciesId: string; points: number }[];

/** One Coach's Roster as it is this week. */
export interface Team {
  slotId: number;
  coach: string;
  poolId: number;
  poolName: string;
  /** After every trade, also those that start next week. */
  pointsLeft: number;
  /** Whether their Pool is still drafting, so there are Picks to come. */
  drafting: boolean;
  /** In the order they were drafted. A traded Free Agent has the place of the one it replaced. */
  picks: Picks;
  /** Species ids, in the order of `picks`. Empty until the Coach names them. */
  teraCaptains: string[];
  /** The same with every trade made. A trade after the Weekly Deadline starts the next week. */
  upcoming: { picks: Picks; teraCaptains: string[] };
  /** Why a finished Roster doesn't fit the Season's rules as they are now. Usually empty. */
  problems: string[];
}

/** Every Coach with a Pokémon, from Pools that are still drafting too. */
export function teamsSoFar(rooms: readonly DraftRoom[]): Team[] {
  return rooms.flatMap((room) =>
    room.coaches
      .filter((coach) => coach.current.length > 0)
      .map((coach) => ({
        slotId: coach.slot_id,
        coach: coach.name,
        poolId: room.pool_id,
        poolName: room.pool_name,
        pointsLeft: coach.points_left,
        drafting: room.status !== "done",
        ...held(coach.current, coach.tera_captains),
        upcoming: held(
          coach.upcoming ?? coach.current,
          coach.upcoming_captains ?? coach.tera_captains,
        ),
        problems: coach.problems ?? [],
      })),
  );
}

function held(mons: DraftCoach["current"], captains: readonly string[]) {
  return {
    picks: mons.map((p) => ({ speciesId: p.species_id, points: p.points })),
    teraCaptains: mons.map((p) => p.species_id).filter((id) => captains.includes(id)),
  };
}

/** Every Roster that is ready to play with. A Pool still drafting has none yet. */
export function draftedTeams(rooms: readonly DraftRoom[]): Team[] {
  return teamsSoFar(rooms).filter((team) => !team.drafting);
}

/** Whom a Coach could play: their own Pool first, because most Matches are inside it. */
export function opponentsOf(teams: readonly Team[], mine: Team): Team[] {
  const others = teams.filter((team) => team.slotId !== mine.slotId);
  return [
    ...others.filter((team) => team.poolId === mine.poolId),
    ...others.filter((team) => team.poolId !== mine.poolId),
  ];
}
