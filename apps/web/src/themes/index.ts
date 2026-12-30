/**
 * The site's two themes: one for colors and one for shapes. Any of one works with any of the other.
 * To add a theme, see docs/themes.md.
 */

export const COLOR_THEMES = {
  midnight: { label: "Midnight", note: "Near black with gold", bar: "#090b10" },
  harbor: { label: "Harbor", note: "Deep teal with a warm lamp", bar: "#0b1a20" },
} as const satisfies Record<
  string,
  { label: string; note: string; /** Its --background. */ bar: string }
>;

export const SHAPE_THEMES = {
  crisp: { label: "Crisp", note: "Small corners, tight buttons" },
  soft: { label: "Soft", note: "Pill buttons, round cards" },
} as const satisfies Record<string, { label: string; note: string }>;

export type ColorTheme = keyof typeof COLOR_THEMES;
export type ShapeTheme = keyof typeof SHAPE_THEMES;
export type Look = { colors: ColorTheme; shapes: ShapeTheme };

export const DEFAULT_LOOK: Look = { colors: "midnight", shapes: "crisp" };

/** Where the browser keeps each choice. */
export const STORED = { colors: "wcd-colors", shapes: "wcd-shapes" } as const;

const bars = Object.fromEntries(Object.entries(COLOR_THEMES).map(([id, { bar }]) => [id, bar]));

/** Runs in <head> before the first paint, so a saved look never flashes the default first. A name
 * that isn't a theme (any more) is ignored. */
export const APPLY_SAVED_LOOK = `(function () {
  var bars = ${JSON.stringify(bars)};
  var shapes = ${JSON.stringify(Object.keys(SHAPE_THEMES))};
  var root = document.documentElement;
  try {
    var c = localStorage.getItem("${STORED.colors}");
    var s = localStorage.getItem("${STORED.shapes}");
    if (c && Object.prototype.hasOwnProperty.call(bars, c)) root.dataset.colors = c;
    if (shapes.includes(s)) root.dataset.shapes = s;
  } catch {}
  // Made here and not by React, which would add a second one if a saved look had changed it.
  var bar = document.createElement("meta");
  bar.name = "theme-color";
  bar.content = bars[root.dataset.colors];
  document.head.append(bar);
})()`;
