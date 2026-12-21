import { describe, expect, it } from "vitest";
import { damageMultiplier } from "@/lib/coverage";
import { typeChart } from "@/lib/dex";
import { fakeFormat } from "@/test/fake-format";

const { chart } = typeChart(fakeFormat());

describe("damageMultiplier", () => {
  it("multiplies across both of a defender's types", () => {
    expect(damageMultiplier(chart, "Water", ["Fire", "Fire"])).toBe(4);
    expect(damageMultiplier(chart, "Fire", ["Grass", "Water"])).toBe(1);
  });

  it("is zero against an immunity", () => {
    expect(damageMultiplier(chart, "Normal", ["Ghost", "Fire"])).toBe(0);
  });

  it("treats an unknown attacking type as neutral", () => {
    expect(damageMultiplier(chart, "Sound", ["Fire"])).toBe(1);
  });
});
