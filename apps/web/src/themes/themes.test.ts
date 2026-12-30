import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { describe, expect, it } from "vitest";
import { COLOR_THEMES, SHAPE_THEMES } from "@/themes";

const read = (path: string) => readFileSync(join(__dirname, path), "utf8");

/** What a theme file sets, by name. */
const slots = (css: string) =>
  Object.fromEntries<string>(
    [...css.matchAll(/^\s*--([\w-]+):\s*(.+);$/gm)].map((m) => [m[1]!, m[2]!]),
  );

const files = (folder: string) =>
  readdirSync(join(__dirname, folder)).map((f) => basename(f, ".css"));

const KINDS = [
  { folder: "colors", listed: Object.keys(COLOR_THEMES), model: "midnight" },
  { folder: "shapes", listed: Object.keys(SHAPE_THEMES), model: "crisp" },
];

describe.each(KINDS)("$folder", ({ folder, listed, model }) => {
  it("lists every theme that has a file, and imports it", () => {
    expect(files(folder).toSorted()).toEqual(listed.toSorted());
    const globals = read("../app/globals.css");
    for (const id of listed) expect(globals).toContain(`themes/${folder}/${id}.css`);
  });

  it.each(listed)("%s fills in every name, and no others", (id) => {
    const css = read(`${folder}/${id}.css`);
    expect(css).toContain(`[data-${folder}="${id}"]`);
    expect(Object.keys(slots(css)).toSorted()).toEqual(
      Object.keys(slots(read(`${folder}/${model}.css`))).toSorted(),
    );
  });
});

type Rgb = readonly [number, number, number];

function rgb(hex: string | undefined): Rgb {
  const m = /^#(..)(..)(..)$/.exec(hex ?? "");
  if (!m) throw new Error(`Write colors as #rrggbb, not ${hex}`);
  return [parseInt(m[1]!, 16), parseInt(m[2]!, 16), parseInt(m[3]!, 16)];
}

/** `top` at this opacity over `under`. */
const over = (top: Rgb, opacity: number, under: Rgb): Rgb => {
  const mix = (i: 0 | 1 | 2) => top[i] * opacity + under[i] * (1 - opacity);
  return [mix(0), mix(1), mix(2)];
};

/** WCAG 2 contrast ratio, from 1 to 21. */
function contrast(a: Rgb, b: Rgb): number {
  const light = (color: Rgb) => {
    const [r, g, b] = color.map((v) => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [dark, bright] = [light(a), light(b)].toSorted((x, y) => x - y) as [number, number];
  return (bright + 0.05) / (dark + 0.05);
}

const PAGE = ["background", "surface", "surface-2"];
const TEXT = 4.5; // WCAG AA for text
const GRAPHIC = 3; // WCAG AA for marks and charts

describe.each(Object.entries(COLOR_THEMES))("%s", (id, { bar }) => {
  const theme = slots(read(`colors/${id}.css`));
  const color = (name: string) => rgb(theme[name]);

  it("gives the browser's bar the page's background", () => {
    expect(bar).toBe(theme.background);
  });

  it.each(
    ["foreground", "muted", "accent", "good", "bad", "warn"].flatMap((text) =>
      PAGE.map((under) => [text, under] as const),
    ),
  )("%s text is readable on %s", (text, under) => {
    expect(contrast(color(text), color(under))).toBeGreaterThanOrEqual(TEXT);
  });

  it.each(["accent", "weak", "very-weak", "resist", "resist-well", "immune", "even"])(
    "text is readable on %s",
    (name) => {
      expect(contrast(color(`on-${name}`), color(name))).toBeGreaterThanOrEqual(TEXT);
    },
  );

  it.each(["you", "opponent", "plus-one"])("%s marks stand out on a card", (name) => {
    expect(contrast(color(name), color("surface"))).toBeGreaterThanOrEqual(GRAPHIC);
  });

  it.each(["elite", "high", "mid", "low"])("a highlighted %s stat is readable", (level) => {
    const text = color(`stat-${level}`);
    expect(contrast(text, over(text, 0.2, color("surface")))).toBeGreaterThanOrEqual(TEXT);
  });
});
