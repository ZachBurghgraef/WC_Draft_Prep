"use client";

import { useSyncExternalStore } from "react";
import {
  COLOR_THEMES,
  DEFAULT_LOOK,
  SHAPE_THEMES,
  STORED,
  type ColorTheme,
  type Look,
  type ShapeTheme,
} from "@/themes";

// The look in use is on <html>, where the script in the root layout put it.
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

function choose<K extends keyof Look>(part: K, id: Look[K]) {
  document.documentElement.dataset[part] = id;
  if (part === "colors") {
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", COLOR_THEMES[id as ColorTheme].bar);
  }
  try {
    localStorage.setItem(STORED[part], id);
  } catch {
    // Storage can be off or full. The look still changes until the page is reloaded.
  }
  listeners.forEach((listener) => {
    listener();
  });
}

function useLook(part: keyof Look): string {
  return useSyncExternalStore(
    subscribe,
    () => document.documentElement.dataset[part] ?? DEFAULT_LOOK[part],
    () => DEFAULT_LOOK[part],
  );
}

/** Lets a Coach choose the site's colors and its shapes, each on its own. */
export function LookPicker() {
  const colors = useLook("colors") as ColorTheme;
  const shapes = useLook("shapes") as ShapeTheme;
  return (
    <div className="space-y-4">
      <Choices
        name="Colors"
        themes={COLOR_THEMES}
        chosen={colors}
        onChoose={(id) => {
          choose("colors", id);
        }}
        look={(id) => ({ "data-colors": id, "data-shapes": shapes })}
      />
      <Choices
        name="Shapes"
        themes={SHAPE_THEMES}
        chosen={shapes}
        onChoose={(id) => {
          choose("shapes", id);
        }}
        look={(id) => ({ "data-colors": colors, "data-shapes": id })}
      />
    </div>
  );
}

function Choices<Id extends string>({
  name,
  themes,
  chosen,
  onChoose,
  look,
}: {
  name: string;
  themes: Record<Id, { label: string; note: string }>;
  chosen: Id;
  onChoose: (id: Id) => void;
  /** What to wrap a theme's sample in. */
  look: (id: Id) => { "data-colors": string; "data-shapes": string };
}) {
  return (
    <fieldset>
      <legend className="text-sm text-muted">{name}</legend>
      <div className="mt-2 grid gap-3 sm:grid-cols-2">
        {(Object.keys(themes) as Id[]).map((id) => (
          <label
            key={id}
            className="card cursor-pointer bg-surface p-3 text-sm has-checked:border-accent has-focus-visible:outline-2"
          >
            <span className="flex items-center gap-2 font-medium">
              <input
                type="radio"
                name={name}
                checked={id === chosen}
                onChange={() => {
                  onChoose(id);
                }}
                className="accent-accent"
              />
              {themes[id].label}
            </span>
            <span className="text-muted">{themes[id].note}</span>
            <span
              aria-hidden
              {...look(id)}
              className="card mt-3 flex items-center gap-2 bg-background p-3 text-xs text-foreground"
            >
              <span className="btn-main">Main</span>
              <span className="btn-quiet">Other</span>
              <span className="text-good">+2</span>
              <span className="text-bad">−1</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
