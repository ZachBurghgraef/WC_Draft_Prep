import { describe, expect, it } from "vitest";
import { getFormat } from "@/lib/format";
import { fakeFormat } from "@/test/fake-format";
import { boostedSpeed, speedMarks, speedRow, spreadsFor, withSpread } from "./speed";

const gen9 = (name: string) => speedRow(getFormat(), "you", name);

describe("speedRow", () => {
  it("takes its speeds from the format it is given", () => {
    // The fake format's Squirtle has base Speed 50.
    expect(speedMarks(speedRow(fakeFormat(), "you", "Squirtle"))).toEqual([100, 163, 179]);
  });

  it("matches the speeds Gen 9 Showdown gives", () => {
    const zapdos = speedRow(getFormat(), "opponent", "Zapdos", {
      nature: "Modest",
      evs: { spe: 252 },
    });
    expect(speedMarks(zapdos)).toEqual([236, 299, 328]);
    expect(speedMarks(zapdos, 0, true)).toEqual([354, 448, 492]);
    expect(zapdos.current).toEqual({ speed: 299, scarf: false });
  });

  it("knows when the Set holds a Choice Scarf, and leaves the Speed out without a Set", () => {
    const set = { item: "Choice Scarf", evs: {} };
    expect(speedRow(fakeFormat(), "you", "Squirtle", set).current).toEqual({
      speed: 100,
      scarf: true,
    });
    expect(speedRow(fakeFormat(), "you", "Squirtle")).not.toHaveProperty("current");
  });

  it("rejects a Pokémon the format doesn't have", () => {
    expect(() => speedRow(fakeFormat(), "you", "Nope")).toThrow(/Nope/);
  });
});

describe("boosts", () => {
  it.each([
    [0, 100],
    [1, 150],
    [2, 200],
    [6, 400],
  ])("+%i turns 100 Speed into %i", (boost, speed) => {
    expect(boostedSpeed(100, boost, false)).toBe(speed);
  });

  it("multiplies a Choice Scarf on top of a boost, rounding down each time", () => {
    // 303 at +1 is 454.5, and 454 with a Scarf is 681.
    expect(boostedSpeed(303, 1, true)).toBe(681);
  });
});

describe("spreadsFor", () => {
  it("finds the fewest EVs that reach a Speed, with a neutral nature if that is enough", () => {
    expect(spreadsFor(gen9("Garchomp"), 300)).toEqual([
      { evs: 240, nature: "neutral", scarf: false, speed: 300 },
    ]);
  });

  it("uses a Speed-raising nature only past what a neutral one reaches", () => {
    const [spread] = spreadsFor(gen9("Garchomp"), 304);
    expect(spread).toMatchObject({ nature: "raising", scarf: false });
    expect(spread?.speed).toBeGreaterThanOrEqual(304);
    expect(spreadsFor(gen9("Garchomp"), 333)).toEqual([
      { evs: 252, nature: "raising", scarf: false, speed: 333 },
    ]);
  });

  it("takes a Speed in the +1 range to mean a Choice Scarf", () => {
    expect(spreadsFor(gen9("Garchomp"), 499)).toEqual([
      { evs: 252, nature: "raising", scarf: true, speed: 499 },
    ]);
  });

  it("gives both choices where the two ranges overlap", () => {
    expect(spreadsFor(gen9("Amoonguss"), 160).map((s) => s.scarf)).toEqual([false, true]);
  });

  it("uses the Speed Terapagos enters battle with, base 85", () => {
    expect(gen9("Terapagos").speeds.neutral[0]).toBe(206);
  });

  it("gives nothing for a Speed outside both ranges", () => {
    for (const speed of [239, 345, 500]) expect(spreadsFor(gen9("Garchomp"), speed)).toEqual([]);
  });

  it("finds the EVs that reach a Speed with a boost", () => {
    const [spread] = spreadsFor(gen9("Heatran"), 333, 1);
    expect(spread).toMatchObject({ nature: "neutral", scarf: false, speed: 333 });
    expect(spreadsFor(gen9("Heatran"), 333)).toMatchObject([{ scarf: true }]);
  });

  it("agrees with the Speed the row has once the spread is assigned", () => {
    const garchomp = gen9("Garchomp");
    for (let target = 240; target <= 499; target++) {
      for (const spread of spreadsFor(garchomp, target)) {
        const { current } = withSpread(garchomp, spread);
        expect(boostedSpeed(current?.speed ?? 0, 0, spread.scarf)).toBe(spread.speed);
        expect(spread.speed).toBeGreaterThanOrEqual(target);
      }
    }
  });
});
