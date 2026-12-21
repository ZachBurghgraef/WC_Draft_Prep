import { test } from "@playwright/test";

// Flows that need features from later milestones. Each `fixme` becomes a real test when its
// milestone starts (M1 access now lives in access.spec.ts); ticket 11 and ADR 0004 call out the M3 battle checks in particular.

test.describe("live draft room (M2)", () => {
  test.fixme("two coaches see each other's picks live", async () => {});
  test.fixme("the pick timer runs out and the turn is skipped", async () => {});
});

test.describe("battle page (M3)", () => {
  test.fixme("embeds the official client pointed at our battle server", async () => {});
  test.fixme("a roster coach logs in inside the iframe and starts a battle", async () => {});
  test.fixme("offers open-in-new-tab when third-party cookies are blocked", async () => {});
});

test.describe("scheduling (M4)", () => {
  test.fixme("a coach enters availability and sees the agreed match time", async () => {});
});

test.describe("spectating and replays (M6)", () => {
  test.fixme("a participant never sees the Live Calc during their battle", async () => {});
  test.fixme("a replay plays back with the Live Calc for everyone", async () => {});
});
