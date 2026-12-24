import type { DraftRoom } from "./types";

/** One Coach's Roster, once their Pool has finished drafting. */
export interface Team {
  slotId: number;
  coach: string;
  poolId: number;
  poolName: string;
  pointsLeft: number;
  /** In the order they were drafted. */
  picks: { speciesId: string; points: number }[];
  /** Species ids, in the order they were drafted. Empty until the Coach names them. */
  teraCaptains: string[];
}

/** Every Roster that is ready to play with. A Pool still drafting has none yet. */
export function draftedTeams(rooms: readonly DraftRoom[]): Team[] {
  return rooms
    .filter((room) => room.status === "done")
    .flatMap((room) =>
      room.coaches
        .filter((coach) => coach.roster.length > 0)
        .map((coach) => ({
          slotId: coach.slot_id,
          coach: coach.name,
          poolId: room.pool_id,
          poolName: room.pool_name,
          pointsLeft: coach.points_left,
          picks: coach.roster.map((p) => ({ speciesId: p.species_id, points: p.points })),
          teraCaptains: coach.roster
            .map((p) => p.species_id)
            .filter((id) => coach.tera_captains.includes(id)),
        })),
    );
}

/** Whom a Coach could play: their own Pool first, because most Matches are inside it. */
export function opponentsOf(teams: readonly Team[], mine: Team): Team[] {
  const others = teams.filter((team) => team.slotId !== mine.slotId);
  return [
    ...others.filter((team) => team.poolId === mine.poolId),
    ...others.filter((team) => team.poolId !== mine.poolId),
  ];
}
