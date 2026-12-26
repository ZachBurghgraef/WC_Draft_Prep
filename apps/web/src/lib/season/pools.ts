import type { Pool, Season } from "./types";

/** The Season's Pools with the Coach's own first, then by draft time. Those without a time are last. */
export function poolsByTime(season: Season): Pool[] {
  const time = (pool: Pool) => (pool.draft_at ? Date.parse(pool.draft_at) : Number.MAX_VALUE);
  const mine = (pool: Pool) => Number(pool.id === season.my_pool_id);
  return season.pools.toSorted((a, b) => mine(b) - mine(a) || time(a) - time(b));
}
