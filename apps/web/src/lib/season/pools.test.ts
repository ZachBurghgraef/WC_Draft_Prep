import { expect, it } from "vitest";
import { poolsByTime } from "./pools";
import type { Season } from "./types";

it("puts the coach's own pool first, then the earliest, then those without a time", () => {
  const pools = [
    { id: 1, draft_at: null },
    { id: 2, draft_at: "2027-01-03T00:00:00Z" },
    { id: 3, draft_at: "2027-01-02T00:00:00Z" },
    { id: 4, draft_at: null },
  ];
  const order = poolsByTime({ my_pool_id: 4, pools } as Season).map((pool) => pool.id);
  expect(order).toEqual([4, 3, 2, 1]);
});
