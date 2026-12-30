import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import type { BaseStats } from "@/lib/dex";
import type { DraftMon } from "@/lib/season/types";
import { Comparison } from "./comparison";

const mon = (id: string) =>
  ({ id, name: id, sprite: id, types: [], points: 1, teraPoints: null }) as unknown as DraftMon;
const STATS: BaseStats = { hp: 1, atk: 1, def: 1, spa: 1, spd: 1, spe: 1 };

const page = (known: BaseStats | undefined) =>
  renderToStaticMarkup(
    <Comparison
      from={{ mon: mon("old"), stats: STATS, pointsLeft: 5 }}
      to={{ mon: mon("new"), stats: known, pointsLeft: 4 }}
      coverage={[]}
      formatId="gen9"
    />,
  );

it("compares base stats", () => {
  expect(page(STATS)).toContain("Base stats");
});

it("leaves base stats out when the site has none for a Pokémon", () => {
  const shown = page(undefined);
  expect(shown).not.toContain("Base stats");
  expect(shown).toContain("Points left");
});
